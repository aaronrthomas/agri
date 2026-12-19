import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query, transaction } from './db.js';
import { authenticate, allow } from './auth.js';
import { calculateAmountPaise } from './pricing.js';

export const router = Router();
const id = z.coerce.number().int().positive();
const money = z.number().int().safe().nonnegative();
const timestamp = z.string().datetime({ offset: true });
const note = z.string().trim().max(2000).nullable().optional();
const name = z.string().trim().min(1).max(200);
const office = allow('owner','manager','staff'), managers = allow('owner','manager');
const fail = (status, message) => { const e=new Error(message); e.status=status; throw e; };
const offset = v => { const n=Number(v||0); return Number.isSafeInteger(n)&&n>=0&&n<=1000000?n:0; };
const get = async (c,sql,args) => {const r=await c.query(sql,args); if(!r.rowCount) fail(404,'Record not found'); return r.rows[0];};
const handle = (schema, fn) => async (req,res,next) => {
 try {
  const data=schema?schema.parse(req.body):undefined;
  const result=await fn(req,data);
  res.status(req.method==='POST'?201:200).json(result);
 } catch(e) {
  if(e instanceof z.ZodError) return res.status(400).json({error:'Validation failed',details:e.flatten()});
  if(e.status) return res.status(e.status).json({error:e.message});
  next(e);
 }
};
router.post('/auth/login',handle(z.object({email:z.string().email(),password:z.string().min(1)}),async (_req,b)=>{
 const r=await query('SELECT id,name,role,password_hash FROM users WHERE email=lower($1) AND active=true',[b.email]);
 if(!r.rowCount || !await bcrypt.compare(b.password,r.rows[0].password_hash)) fail(401,'Invalid credentials');
 const u=r.rows[0];
 return {token:jwt.sign({},process.env.JWT_SECRET,{subject:String(u.id),expiresIn:'8h',algorithm:'HS256'}),token_type:'Bearer',expires_in:28800,user:{id:u.id,name:u.name,role:u.role}};
}));
router.use(authenticate);
router.get('/auth/me',handle(null,req=>req.user));

router.get('/farmers',office,handle(null,async req=>(await query('SELECT * FROM farmers ORDER BY id DESC LIMIT 100 OFFSET $1',[offset(req.query.offset)])).rows));
router.post('/farmers',office,handle(z.object({name,phone:z.string().min(5).max(20),village:name,district:note,notes:note}),async (_req,b)=>(await query('INSERT INTO farmers(name,phone,village,district,notes) VALUES($1,$2,$3,$4,$5) RETURNING *',[b.name,b.phone,b.village,b.district??null,b.notes??null])).rows[0]));
router.post('/fields',office,handle(z.object({farmer_id:id,name:note,village:name,crop:note,area_acres:z.number().positive()}),async (_req,b)=>(await query('INSERT INTO fields(farmer_id,name,village,crop,area_acres) VALUES($1,$2,$3,$4,$5) RETURNING *',[b.farmer_id,b.name??null,b.village,b.crop??null,b.area_acres])).rows[0]));
router.get('/fields',office,handle(null,async req=>(await query('SELECT * FROM fields WHERE ($1::bigint IS NULL OR farmer_id=$1) ORDER BY id DESC LIMIT 100',[req.query.farmer_id?id.parse(req.query.farmer_id):null])).rows));
router.get('/equipment',handle(null,async ()=>(await query('SELECT * FROM equipment ORDER BY id')).rows));
router.post('/equipment',managers,handle(z.object({name,category:name,registration_number:note,billing_unit:z.enum(['hour','acre','day']),rate_paise:money}),async (_req,b)=>(await query('INSERT INTO equipment(name,category,registration_number,billing_unit,rate_paise) VALUES($1,$2,$3,$4,$5) RETURNING *',[b.name,b.category,b.registration_number??null,b.billing_unit,b.rate_paise])).rows[0]));
router.get('/equipment/availability',handle(null,async req=>{
 const eid=id.parse(req.query.equipment_id),start=timestamp.parse(req.query.start_at),end=timestamp.parse(req.query.end_at);
 if(new Date(end)<=new Date(start)) fail(400,'Invalid time range');
 const r=await query("SELECT e.id,e.status,(e.status='available' AND NOT EXISTS(SELECT 1 FROM bookings b WHERE b.equipment_id=e.id AND b.status IN ('confirmed','in_progress') AND b.period && tstzrange($2::timestamptz,$3::timestamptz,'[)'))) AS available FROM equipment e WHERE e.id=$1",[eid,start,end]);
 return r.rows[0]||fail(404,'Equipment not found');
}));
router.get('/operators',office,handle(null,async ()=>(await query('SELECT * FROM operators ORDER BY id')).rows));
router.post('/operators',managers,handle(z.object({name,phone:note}),async (_req,b)=>(await query('INSERT INTO operators(name,phone) VALUES($1,$2) RETURNING *',[b.name,b.phone??null])).rows[0]));

router.get('/bookings',office,handle(null,async req=>(await query('SELECT * FROM bookings ORDER BY start_at DESC LIMIT 100 OFFSET $1',[offset(req.query.offset)])).rows));
router.post('/bookings',office,handle(z.object({farmer_id:id,field_id:id.nullable().optional(),equipment_id:id,operator_id:id.nullable().optional(),start_at:timestamp,end_at:timestamp,group_name:note,notes:note}),async (_req,b)=>{
 if(new Date(b.end_at)<=new Date(b.start_at)) fail(400,'end_at must follow start_at');
 return transaction(async c=>{
  if(b.field_id) {const f=await get(c,'SELECT farmer_id FROM fields WHERE id=$1',[b.field_id]);if(String(f.farmer_id)!==String(b.farmer_id)) fail(400,'Field belongs to another farmer');}
  return (await c.query('INSERT INTO bookings(farmer_id,field_id,equipment_id,operator_id,start_at,end_at,group_name,notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[b.farmer_id,b.field_id??null,b.equipment_id,b.operator_id??null,b.start_at,b.end_at,b.group_name??null,b.notes??null])).rows[0];
 });
}));
router.patch('/bookings/:id',managers,handle(z.object({status:z.enum(['requested','confirmed','in_progress','completed','cancelled']),operator_id:id.nullable().optional(),notes:note}),async (req,b)=>transaction(async c=>{
 const booking=await get(c,'SELECT * FROM bookings WHERE id=$1 FOR UPDATE',[id.parse(req.params.id)]);
 const transitions={requested:['confirmed','cancelled'],confirmed:['in_progress','cancelled'],in_progress:['completed','cancelled'],completed:[],cancelled:[]};
 if(booking.status!==b.status && !transitions[booking.status].includes(b.status)) fail(409,'Invalid status transition');
 if(booking.status===b.status && !['requested','confirmed'].includes(b.status)) fail(409,'Booking is finalized');
 if(b.status==='completed') fail(409,'Use job completion endpoint');
 if(['confirmed','in_progress'].includes(b.status)) {
  const e=await get(c,'SELECT status,rate_paise,billing_unit FROM equipment WHERE id=$1 FOR UPDATE',[booking.equipment_id]);
  if(e.status!=='available') fail(409,'Equipment unavailable');
  await c.query('UPDATE bookings SET agreed_rate_paise=COALESCE(agreed_rate_paise,$2),agreed_billing_unit=COALESCE(agreed_billing_unit,$3) WHERE id=$1',[booking.id,e.rate_paise,e.billing_unit]);
  const opId=b.operator_id===undefined?booking.operator_id:b.operator_id;
  if(opId) {const op=await get(c,'SELECT active FROM operators WHERE id=$1',[opId]);if(!op.active) fail(409,'Operator inactive');}
 }
 return (await c.query('UPDATE bookings SET status=$2,operator_id=CASE WHEN $5::boolean THEN $3 ELSE operator_id END,notes=COALESCE($4,notes) WHERE id=$1 RETURNING *',[booking.id,b.status,b.operator_id??null,b.notes??null,b.operator_id!==undefined])).rows[0];
})));
router.get('/schedules',office,handle(null,async ()=>(await query("SELECT b.*,f.name AS farmer_name,e.name AS equipment_name,o.name AS operator_name FROM bookings b JOIN farmers f ON f.id=b.farmer_id JOIN equipment e ON e.id=b.equipment_id LEFT JOIN operators o ON o.id=b.operator_id WHERE b.status IN ('confirmed','in_progress') ORDER BY b.start_at LIMIT 200")).rows));

router.post('/jobs/:id/complete',office,handle(z.object({start_meter:z.number().nonnegative(),end_meter:z.number().nonnegative(),area_acres:z.number().nonnegative().optional(),downtime_hours:z.number().nonnegative().default(0),farmer_confirmed:z.boolean().default(false),photo_url:z.string().url().nullable().optional(),notes:note}),async (req,b)=>transaction(async c=>{
 if(b.downtime_hours>b.end_meter-b.start_meter) fail(400,'Downtime exceeds meter difference');
 if(b.end_meter<b.start_meter) fail(400,'Invalid meter readings');
 const booking=await get(c,'SELECT * FROM bookings WHERE id=$1 FOR UPDATE',[id.parse(req.params.id)]);
 if(booking.status!=='in_progress') fail(409,'Booking must be in progress');
 const job=(await c.query('INSERT INTO jobs(booking_id,start_meter,end_meter,area_acres,downtime_hours,farmer_confirmed,photo_url,notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[booking.id,b.start_meter,b.end_meter,b.area_acres??null,b.downtime_hours,b.farmer_confirmed,b.photo_url??null,b.notes??null])).rows[0];
 await c.query("UPDATE bookings SET status='completed' WHERE id=$1",[booking.id]);
 await c.query('UPDATE equipment SET engine_hours=GREATEST(engine_hours,$2) WHERE id=$1',[booking.equipment_id,b.end_meter]);
 return job;
})));
router.post('/fuel-logs',office,handle(z.object({equipment_id:id,job_id:id.nullable().optional(),litres:z.number().positive(),cost_paise:money}),async (_req,b)=>transaction(async c=>{ if(b.job_id){const j=await get(c,'SELECT b.equipment_id FROM jobs j JOIN bookings b ON b.id=j.booking_id WHERE j.id=$1',[b.job_id]);if(String(j.equipment_id)!==String(b.equipment_id)) fail(400,'Job belongs to another equipment');} return (await c.query('INSERT INTO fuel_logs(equipment_id,job_id,litres,cost_paise) VALUES($1,$2,$3,$4) RETURNING *',[b.equipment_id,b.job_id??null,b.litres,b.cost_paise])).rows[0];})));
router.get('/tools',office,handle(null,async ()=>(await query('SELECT * FROM tools ORDER BY id')).rows));
router.post('/tools',managers,handle(z.object({name,description:note,rate_paise:money.default(30000)}),async (_req,b)=>(await query('INSERT INTO tools(name,description,rate_paise) VALUES($1,$2,$3) RETURNING *',[b.name,b.description??null,b.rate_paise])).rows[0]));
router.post('/tools/checkout',office,handle(z.object({tool_id:id,farmer_id:id,due_at:timestamp,condition_out:note,deposit_paise:money.default(100000)}),async (_req,b)=>transaction(async c=>{
 if(new Date(b.due_at)<=new Date()) fail(400,'Due date must be in future');
 const tool=await get(c,'SELECT * FROM tools WHERE id=$1 FOR UPDATE',[b.tool_id]);
 if(!tool.available) fail(409,'Tool unavailable');
 const rental=(await c.query('INSERT INTO tool_rentals(tool_id,farmer_id,due_at,condition_out,deposit_paise) VALUES($1,$2,$3,$4,$5) RETURNING *',[b.tool_id,b.farmer_id,b.due_at,b.condition_out??null,b.deposit_paise])).rows[0];
 await c.query('UPDATE tools SET available=false WHERE id=$1',[b.tool_id]);
 return rental;
})));
router.post('/tools/return',office,handle(z.object({rental_id:id,condition_in:note,late_fee_paise:money.default(0),damage_fee_paise:money.default(0)}),async (_req,b)=>transaction(async c=>{
 const rental=await get(c,'SELECT * FROM tool_rentals WHERE id=$1 FOR UPDATE',[b.rental_id]);
 if(rental.returned_at) fail(409,'Tool already returned');
 const refund=Math.max(0,Number(rental.deposit_paise)-b.late_fee_paise-b.damage_fee_paise);
 const row=(await c.query('UPDATE tool_rentals SET returned_at=now(),condition_in=$2,late_fee_paise=$3,damage_fee_paise=$4,refund_paise=$5 WHERE id=$1 RETURNING *',[b.rental_id,b.condition_in??null,b.late_fee_paise,b.damage_fee_paise,refund])).rows[0];
 await c.query('UPDATE tools SET available=true WHERE id=$1',[rental.tool_id]);
 return row;
})));
router.post('/maintenance',managers,handle(z.object({equipment_id:id,kind:z.enum(['service','breakdown','repair']),notes:note,mechanic:note,cost_paise:money.default(0),at_engine_hours:z.number().nonnegative().optional()}),async (_req,b)=>transaction(async c=>{
 const row=(await c.query('INSERT INTO maintenance(equipment_id,kind,notes,mechanic,cost_paise,at_engine_hours) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',[b.equipment_id,b.kind,b.notes??null,b.mechanic??null,b.cost_paise,b.at_engine_hours??null])).rows[0];
 if(b.kind==='breakdown') { await c.query("UPDATE equipment SET status='maintenance' WHERE id=$1",[b.equipment_id]); await c.query("UPDATE bookings SET needs_rescheduling=true WHERE equipment_id=$1 AND status IN ('confirmed','in_progress')",[b.equipment_id]); }
 if(b.kind==='repair') await c.query("UPDATE equipment SET status='available' WHERE id=$1",[b.equipment_id]);
 return row;
})));
router.get('/spare-parts',office,handle(null,async ()=>(await query('SELECT * FROM spare_parts ORDER BY name')).rows));
router.post('/spare-parts',managers,handle(z.object({name,quantity:z.number().int().nonnegative().default(0),reorder_level:z.number().int().nonnegative().default(0)}),async (_req,b)=>(await query('INSERT INTO spare_parts(name,quantity,reorder_level) VALUES($1,$2,$3) RETURNING *',[b.name,b.quantity,b.reorder_level])).rows[0]));
router.post('/invoices',office,handle(z.object({booking_id:id,discount_paise:money.default(0)}),async (_req,b)=>transaction(async c=>{
 const booking=await get(c,'SELECT b.*,j.start_meter,j.end_meter,j.downtime_hours,j.area_acres,j.farmer_confirmed FROM bookings b JOIN jobs j ON j.booking_id=b.id WHERE b.id=$1 FOR UPDATE OF b',[b.booking_id]);
 if(booking.status!=='completed') fail(409,'Job must be completed first');
 if(!booking.farmer_confirmed || booking.agreed_rate_paise===null) fail(409,'Verified job and agreed rate required');
 const rate=Number(booking.agreed_rate_paise);
 const units=booking.agreed_billing_unit==='hour'?Number(booking.end_meter)-Number(booking.start_meter)-Number(booking.downtime_hours):booking.agreed_billing_unit==='acre'?Number(booking.area_acres):Math.ceil((new Date(booking.end_at)-new Date(booking.start_at))/86400000);
 const quantity=Math.round(units*1000);
 if(!Number.isSafeInteger(quantity)||quantity<=0) fail(400,'Invalid billable quantity');
 if(!Number.isSafeInteger(rate)) fail(400,'Rate out of bounds');
 const total=calculateAmountPaise(rate,quantity,b.discount_paise);
 return (await c.query('INSERT INTO invoices(booking_id,quantity_thousandths,rate_paise,discount_paise,total_paise) VALUES($1,$2,$3,$4,$5) RETURNING *',[b.booking_id,quantity,rate,b.discount_paise,total])).rows[0];
})));
router.get('/invoices',office,handle(null,async ()=>(await query('SELECT * FROM invoice_balances ORDER BY id DESC LIMIT 100')).rows));
router.post('/payments',office,handle(z.object({invoice_id:id,amount_paise:z.number().int().safe().positive(),method:z.enum(['cash','upi','credit_adjustment']),reference:note}),async (_req,b)=>transaction(async c=>{
 const invoice=await get(c,'SELECT * FROM invoices WHERE id=$1 FOR UPDATE',[b.invoice_id]);
 const totals=await c.query('SELECT COALESCE(SUM(amount_paise),0)::BIGINT AS paid FROM payments WHERE invoice_id=$1',[b.invoice_id]);
 if(BigInt(b.amount_paise)>BigInt(invoice.total_paise)-BigInt(totals.rows[0].paid)) fail(409,'Payment exceeds outstanding balance');
 return (await c.query('INSERT INTO payments(invoice_id,amount_paise,method,reference) VALUES($1,$2,$3,$4) RETURNING *',[b.invoice_id,b.amount_paise,b.method,b.reference??null])).rows[0];
})));
router.get('/analytics/overview',managers,handle(null,async ()=>{
 const [f,e,b,i]=await Promise.all([query('SELECT COUNT(*)::int AS count FROM farmers'),query('SELECT COUNT(*)::int AS count FROM equipment'),query('SELECT status,COUNT(*)::int AS count FROM bookings GROUP BY status'),query('SELECT COALESCE(SUM(total_paise),0)::BIGINT AS billed_paise,COALESCE(SUM(paid_paise),0)::BIGINT AS collected_paise,COALESCE(SUM(outstanding_paise),0)::BIGINT AS outstanding_paise FROM invoice_balances')]);
 return {farmer_count:f.rows[0].count,equipment_count:e.rows[0].count,bookings:b.rows,billing:i.rows[0]};
}));

router.get('/alerts/maintenance',managers,handle(null,async ()=>(await query("SELECT * FROM bookings WHERE needs_rescheduling=true AND status IN ('confirmed','in_progress') ORDER BY start_at")).rows));
router.patch('/bookings/:id/reschedule',managers,handle(z.object({start_at:timestamp,end_at:timestamp,equipment_id:id}),async(req,b)=>transaction(async c=>{
 if(new Date(b.end_at)<=new Date(b.start_at)) fail(400,'Invalid time range');
 const old=await get(c,'SELECT * FROM bookings WHERE id=$1 FOR UPDATE',[id.parse(req.params.id)]);
 if(old.status!=='confirmed') fail(409,'Only confirmed bookings can be rescheduled');
 const e=await get(c,'SELECT * FROM equipment WHERE id=$1 FOR UPDATE',[b.equipment_id]);
 if(e.status!=='available'||e.billing_unit!==old.agreed_billing_unit) fail(409,'Incompatible or unavailable equipment');
 return (await c.query('UPDATE bookings SET start_at=$2,end_at=$3,equipment_id=$4,needs_rescheduling=false WHERE id=$1 RETURNING *',[old.id,b.start_at,b.end_at,b.equipment_id])).rows[0];
})));
const editable={
 farmers:{name,phone:z.string().min(5).max(20),village:name,district:note,notes:note},
 fields:{name:note,village:name,crop:note,area_acres:z.number().positive()},
 equipment:{name,category:name,registration_number:note,rate_paise:money},
 operators:{name,phone:note,active:z.boolean()},
 tools:{name,description:note,rate_paise:money},
 'spare-parts':{name,quantity:z.number().int().nonnegative(),reorder_level:z.number().int().nonnegative()}
};
for(const [resource,fields] of Object.entries(editable)){
 const table=resource==='spare-parts'?'spare_parts':resource;
 router.patch('/'+resource+'/:id',managers,handle(z.object(fields).partial().strict(),async(req,b)=>{
 const entries=Object.entries(b);if(!entries.length) fail(400,'No changes supplied');
 return get({query},'UPDATE '+table+' SET '+entries.map(([k],i)=>k+'=$'+(i+2)).join(',')+' WHERE id=$1 RETURNING *',[id.parse(req.params.id),...entries.map(([,v])=>v)]);
 }));
 router.delete('/'+resource+'/:id',managers,handle(null,async req=>{
 try{return await get({query},'DELETE FROM '+table+' WHERE id=$1 RETURNING id',[id.parse(req.params.id)]);}catch(e){if(e.code==='23503') fail(409,'Record has historical references');throw e;}
 }));
}
