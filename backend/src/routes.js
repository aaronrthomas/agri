import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { query,tx,fail,first,paise } from './db.js';
import { charge,refund } from './pricing.js';
const r=Router(), asyncHandler=f=>(req,res,next)=>Promise.resolve(f(req,res)).catch(next);
const id=z.coerce.number().int().positive(), text=z.string().trim().min(1);
const dt=z.string().datetime({offset:true}), nonneg=z.coerce.number().finite().nonnegative();
function valid(schema,body){const p=schema.safeParse(body);if(!p.success)fail(400,p.error.issues.map(x=>x.path.join('.')+': '+x.message).join('; '));return p.data;}
function auth(req,_res,next){try{const m=/^Bearer (.+)$/i.exec(req.headers.authorization||'');if(!m)fail(401,'Bearer token required');const p=jwt.verify(m[1],process.env.JWT_SECRET,{algorithms:['HS256']});req.user={id:p.sub,role:p.role};next();}catch(e){next(e.status?e:Object.assign(new Error('Invalid or expired token'),{status:401}));}}
const allow=(...roles)=>(req,_res,next)=>roles.includes(req.user?.role)?next():next(Object.assign(new Error('Insufficient permissions'),{status:403}));
const staff=allow('OWNER','MANAGER'),operators=allow('OWNER','MANAGER','OPERATOR'),owner=allow('OWNER');
r.post('/auth/setup',asyncHandler(async(req,res)=>{
 if(!process.env.SETUP_KEY||req.get('x-setup-key')!==process.env.SETUP_KEY)fail(403,'Invalid setup key');
 const a=valid(z.object({name:text,email:z.string().email(),password:z.string().min(12)}),req.body);
 const user=await tx(async c=>{
  await c.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE');
  if((await c.query("SELECT id FROM users WHERE role='OWNER' LIMIT 1")).rowCount)fail(409,'Owner exists');
  const hash=await bcrypt.hash(a.password,12);
  return (await c.query("INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,'OWNER') RETURNING id,name,email,role",[a.name,a.email.toLowerCase(),hash])).rows[0];
 });
 res.status(201).json(user);
}));
r.post('/auth/login',asyncHandler(async(req,res)=>{
 const a=valid(z.object({email:z.string().email(),password:text}),req.body);
 const u=(await query('SELECT * FROM users WHERE email=$1',[a.email.toLowerCase()])).rows[0];
 if(!u||!await bcrypt.compare(a.password,u.password_hash))fail(401,'Invalid credentials');
 res.json({token:jwt.sign({role:u.role},process.env.JWT_SECRET,{subject:String(u.id),expiresIn:'8h',algorithm:'HS256'}),user:{id:u.id,name:u.name,role:u.role,email:u.email}});
}));
r.use(auth);
r.get('/auth/me',asyncHandler(async(req,res)=>res.json(first(await query('SELECT id,name,email,role FROM users WHERE id=$1',[req.user.id])))));
r.post('/users',owner,asyncHandler(async(req,res)=>{
 const a=valid(z.object({name:text,email:z.string().email(),password:z.string().min(12),role:z.enum(['OWNER','MANAGER','OPERATOR','FARMER','MECHANIC'])}),req.body);
 res.status(201).json((await query('INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id,name,email,role',[a.name,a.email.toLowerCase(),await bcrypt.hash(a.password,12),a.role])).rows[0]);
}));
r.get('/villages',staff,asyncHandler(async(_req,res)=>res.json((await query('SELECT * FROM villages ORDER BY name')).rows)));
r.post('/villages',staff,asyncHandler(async(req,res)=>{
 const a=valid(z.object({name:text,district:text,acres_per_bigha:z.coerce.number().positive().optional()}),req.body);
 res.status(201).json((await query('INSERT INTO villages(name,district,acres_per_bigha) VALUES($1,$2,$3) RETURNING *',[a.name,a.district,a.acres_per_bigha??null])).rows[0]);
}));
r.post('/groups',staff,asyncHandler(async(req,res)=>{
 const a=valid(z.object({name:text,discount_percent:z.coerce.number().min(0).max(100).default(0)}),req.body);
 res.status(201).json((await query('INSERT INTO farmer_groups(name,discount_percent) VALUES($1,$2) RETURNING *',[a.name,a.discount_percent])).rows[0]);
}));
r.get('/farmers',staff,asyncHandler(async(_req,res)=>res.json((await query('SELECT * FROM farmers ORDER BY id DESC LIMIT 500')).rows)));
r.post('/farmers',staff,asyncHandler(async(req,res)=>{
 const a=valid(z.object({name:text,phone:text,village_id:id.optional(),group_id:id.optional()}),req.body);
 res.status(201).json((await query('INSERT INTO farmers(name,phone,village_id,group_id) VALUES($1,$2,$3,$4) RETURNING *',[a.name,a.phone,a.village_id??null,a.group_id??null])).rows[0]);
}));
r.get('/fields',staff,asyncHandler(async(req,res)=>res.json((await query('SELECT * FROM fields WHERE ($1::bigint IS NULL OR farmer_id=$1) ORDER BY id DESC LIMIT 500',[req.query.farmer_id?valid(id,req.query.farmer_id):null])).rows)));
r.post('/fields',staff,asyncHandler(async(req,res)=>{
 const a=valid(z.object({farmer_id:id,village_id:id,name:text,crop:z.string().optional(),area_acres:z.coerce.number().positive().optional(),area_bigha:z.coerce.number().positive().optional()}).refine(x=>x.area_acres!==undefined||x.area_bigha!==undefined,'Specify area'),req.body);
 let area=a.area_acres;
 if(area===undefined){const v=first(await query('SELECT acres_per_bigha FROM villages WHERE id=$1',[a.village_id]));if(!v.acres_per_bigha)fail(400,'Village conversion not set');area=Number(v.acres_per_bigha)*a.area_bigha;}
 res.status(201).json((await query('INSERT INTO fields(farmer_id,village_id,name,crop,area_acres) VALUES($1,$2,$3,$4,$5) RETURNING *',[a.farmer_id,a.village_id,a.name,a.crop??null,area])).rows[0]);
}));
r.get('/equipment',asyncHandler(async(_req,res)=>res.json((await query('SELECT * FROM equipment ORDER BY id')).rows)));
r.post('/equipment',staff,asyncHandler(async(req,res)=>{
 const a=valid(z.object({code:text,name:text,kind:z.enum(['TRACTOR','ROTAVATOR','SEED_DRILL','HARVESTER','STRAW_REAPER','TOOL','OTHER']),billing_unit:z.enum(['HOUR','ACRE','DAY']),rate_rupees:nonneg,service_interval_hours:z.coerce.number().positive().optional()}),req.body);
 res.status(201).json((await query('INSERT INTO equipment(code,name,kind,billing_unit,rate_paise,service_interval_hours) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',[a.code,a.name,a.kind,a.billing_unit,paise(a.rate_rupees),a.service_interval_hours??null])).rows[0]);
}));
r.get('/operators',staff,asyncHandler(async(_req,res)=>res.json((await query('SELECT * FROM operators ORDER BY id')).rows)));
r.post('/operators',staff,asyncHandler(async(req,res)=>{
 const a=valid(z.object({name:text,phone:z.string().optional(),hourly_wage_rupees:nonneg.default(0)}),req.body);
 res.status(201).json((await query('INSERT INTO operators(name,phone,hourly_wage_paise) VALUES($1,$2,$3) RETURNING *',[a.name,a.phone??null,paise(a.hourly_wage_rupees)])).rows[0]);
}));
r.post('/operators/:id/leave',staff,asyncHandler(async(req,res)=>{
 const a=valid(z.object({start:dt,end:dt}),req.body);
 if(new Date(a.end)<=new Date(a.start))fail(400,'Invalid interval');
 res.status(201).json((await query("INSERT INTO operator_leave(operator_id,period) VALUES($1,tstzrange($2,$3,'[)')) RETURNING id",[valid(id,req.params.id),a.start,a.end])).rows[0]);
}));
r.get('/equipment/availability',staff,asyncHandler(async(req,res)=>{
 const a=valid(z.object({start:dt,end:dt}),req.query);
 if(new Date(a.end)<=new Date(a.start))fail(400,'Invalid interval');
 const equipment=(await query("SELECT * FROM equipment e WHERE status='AVAILABLE' AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.equipment_id=e.id AND b.status IN ('CONFIRMED','IN_PROGRESS','COMPLETED') AND b.scheduled_period && tstzrange($1,$2,'[)'))",[a.start,a.end])).rows;
 const availableOperators=(await query("SELECT * FROM operators o WHERE status='AVAILABLE' AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.operator_id=o.id AND b.status IN ('CONFIRMED','IN_PROGRESS','COMPLETED') AND b.scheduled_period && tstzrange($1,$2,'[)')) AND NOT EXISTS (SELECT 1 FROM operator_leave l WHERE l.operator_id=o.id AND l.period && tstzrange($1,$2,'[)'))",[a.start,a.end])).rows;
 res.json({equipment,operators:availableOperators});
}));
r.get('/bookings',staff,asyncHandler(async(_req,res)=>res.json((await query("SELECT b.*,lower(scheduled_period) AS start_time,upper(scheduled_period) AS end_time FROM bookings b ORDER BY created_at,id LIMIT 500")).rows)));
r.post('/bookings',staff,asyncHandler(async(req,res)=>{
 const a=valid(z.object({farmer_id:id,field_id:id.optional(),equipment_id:id,desired_start:dt,desired_end:dt,source:z.enum(['STAFF','CALL','MISSED_CALL','WHATSAPP','WEB']).default('STAFF'),notes:z.string().optional()}),req.body);
 if(new Date(a.desired_end)<=new Date(a.desired_start))fail(400,'Invalid time range');
 if(a.field_id){const f=first(await query('SELECT farmer_id FROM fields WHERE id=$1',[a.field_id]));if(String(f.farmer_id)!==String(a.farmer_id))fail(400,'Field belongs to another farmer');}
 res.status(201).json((await query('INSERT INTO bookings(farmer_id,field_id,equipment_id,desired_start,desired_end,source,notes) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[a.farmer_id,a.field_id??null,a.equipment_id,a.desired_start,a.desired_end,a.source,a.notes??null])).rows[0]);
}));
r.patch('/bookings/:id',staff,asyncHandler(async(req,res)=>{
 const a=valid(z.object({status:z.enum(['QUEUED','CONFIRMED','IN_PROGRESS','CANCELLED']),operator_id:id.optional(),start:dt.optional(),end:dt.optional(),priority:z.coerce.number().int().nonnegative().optional(),reason:z.string().optional()}),req.body);
 const result=await tx(async c=>{
  const b=first(await c.query('SELECT * FROM bookings WHERE id=$1 FOR UPDATE',[valid(id,req.params.id)]));
  const allowed={REQUESTED:['QUEUED','CONFIRMED','CANCELLED'],QUEUED:['CONFIRMED','CANCELLED'],CONFIRMED:['IN_PROGRESS','CANCELLED','QUEUED'],IN_PROGRESS:['CANCELLED'],COMPLETED:[],CANCELLED:[]};
  if(a.status!==b.status&&!allowed[b.status].includes(a.status))fail(409,'Invalid status transition');
  const operator=a.operator_id??b.operator_id, start=a.start??b.desired_start, end=a.end??b.desired_end;
  if(new Date(end)<=new Date(start))fail(400,'Invalid interval');
  if(['CONFIRMED','IN_PROGRESS'].includes(a.status)){
   if(!operator)fail(400,'operator_id required');
   const machine=first(await c.query('SELECT status FROM equipment WHERE id=$1 FOR SHARE',[b.equipment_id]));
   const op=first(await c.query('SELECT status FROM operators WHERE id=$1 FOR SHARE',[operator]));
   if(machine.status!=='AVAILABLE'||op.status!=='AVAILABLE')fail(409,'Resource unavailable');
   const leave=await c.query("SELECT 1 FROM operator_leave WHERE operator_id=$1 AND period && tstzrange($2,$3,'[)')",[operator,start,end]);
   if(leave.rowCount)fail(409,'Operator on leave');
  }
  const scheduled=['CONFIRMED','IN_PROGRESS'].includes(a.status);
  const updated=(await c.query("UPDATE bookings SET status=$2,operator_id=$3,scheduled_period=CASE WHEN $4::boolean THEN tstzrange($5,$6,'[)') ELSE NULL END,priority=COALESCE($7,priority) WHERE id=$1 RETURNING *",[b.id,a.status,operator,scheduled,start,end,a.priority??null])).rows[0];
  await c.query('INSERT INTO booking_audit(booking_id,actor_id,action,details) VALUES($1,$2,$3,$4)',[b.id,req.user.id,'STATUS_UPDATE',JSON.stringify({from:b.status,to:a.status,reason:a.reason??null})]);
  return updated;
 });res.json(result);
}));
r.get('/schedules',staff,asyncHandler(async(_req,res)=>res.json((await query("SELECT id,farmer_id,equipment_id,operator_id,status,lower(scheduled_period) AS start_time,upper(scheduled_period) AS end_time FROM bookings WHERE scheduled_period IS NOT NULL ORDER BY lower(scheduled_period) DESC LIMIT 500")).rows)));
r.post('/jobs/:bookingId/complete',operators,asyncHandler(async(req,res)=>{
 const a=valid(z.object({start_meter:nonneg,end_meter:nonneg,billable_hours:nonneg,area_acres:nonneg.default(0),downtime_hours:nonneg.default(0),photo_url:z.string().url().optional(),farmer_confirmed:z.boolean().default(false)}),req.body);
 if(a.end_meter<a.start_meter||a.billable_hours>a.end_meter-a.start_meter)fail(400,'Invalid meter readings');
 const result=await tx(async c=>{
  const b=first(await c.query('SELECT * FROM bookings WHERE id=$1 FOR UPDATE',[valid(id,req.params.bookingId)]));
  if(b.status!=='IN_PROGRESS')fail(409,'Booking must be in progress');
  const machine=first(await c.query('SELECT engine_hours FROM equipment WHERE id=$1 FOR UPDATE',[b.equipment_id]));
  if(a.end_meter<Number(machine.engine_hours))fail(409,'Meter reading moved backwards');
  const job=(await c.query('INSERT INTO jobs(booking_id,start_meter,end_meter,billable_hours,area_acres,downtime_hours,photo_url,farmer_confirmed) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[b.id,a.start_meter,a.end_meter,a.billable_hours,a.area_acres,a.downtime_hours,a.photo_url??null,a.farmer_confirmed])).rows[0];
  await c.query('UPDATE equipment SET engine_hours=$2 WHERE id=$1',[b.equipment_id,a.end_meter]);
  await c.query("UPDATE bookings SET status='COMPLETED' WHERE id=$1",[b.id]);
  return job;
 });res.status(201).json(result);
}));
r.post('/fuel-logs',operators,asyncHandler(async(req,res)=>{
 const a=valid(z.object({equipment_id:id,job_id:id.optional(),litres:z.coerce.number().positive(),cost_rupees:nonneg}),req.body);
 if(a.job_id){const job=first(await query('SELECT b.equipment_id FROM jobs j JOIN bookings b ON b.id=j.booking_id WHERE j.id=$1',[a.job_id]));if(String(job.equipment_id)!==String(a.equipment_id))fail(400,'Job belongs to another machine');}
 res.status(201).json((await query('INSERT INTO fuel_logs(equipment_id,job_id,litres,cost_paise) VALUES($1,$2,$3,$4) RETURNING *',[a.equipment_id,a.job_id??null,a.litres,paise(a.cost_rupees)])).rows[0]);
}));
r.post('/tools/checkout',staff,asyncHandler(async(req,res)=>{
 const a=valid(z.object({equipment_id:id,farmer_id:id,due_at:dt,condition_out:text,deposit_rupees:nonneg.default(1000)}),req.body);
 if(new Date(a.due_at)<=new Date())fail(400,'Due date must be in the future');
 const machine=first(await query('SELECT kind,status FROM equipment WHERE id=$1',[a.equipment_id]));
 if(machine.kind!=='TOOL'||machine.status!=='AVAILABLE')fail(409,'Tool unavailable');
 res.status(201).json((await query('INSERT INTO tool_rentals(equipment_id,farmer_id,due_at,condition_out,deposit_paise) VALUES($1,$2,$3,$4,$5) RETURNING *',[a.equipment_id,a.farmer_id,a.due_at,a.condition_out,paise(a.deposit_rupees)])).rows[0]);
}));
r.post('/tools/return',staff,asyncHandler(async(req,res)=>{
 const a=valid(z.object({rental_id:id,condition_in:text,damage_rupees:nonneg.default(0),late_fee_rupees:nonneg.default(0)}),req.body);
 const result=await tx(async c=>{
  const rental=first(await c.query('SELECT * FROM tool_rentals WHERE id=$1 FOR UPDATE',[a.rental_id]));
  if(rental.returned_at)fail(409,'Tool already returned');
  return (await c.query('UPDATE tool_rentals SET returned_at=now(),condition_in=$2,damage_paise=$3,late_fee_paise=$4,deposit_refunded_paise=$5 WHERE id=$1 RETURNING *',[a.rental_id,a.condition_in,paise(a.damage_rupees),paise(a.late_fee_rupees),refund(Number(rental.deposit_paise),paise(a.damage_rupees))])).rows[0];
 });res.json(result);
}));
r.get('/tools/overdue',staff,asyncHandler(async(_req,res)=>res.json((await query('SELECT * FROM tool_rentals WHERE returned_at IS NULL AND due_at<now() ORDER BY due_at')).rows)));
r.post('/maintenance',staff,asyncHandler(async(req,res)=>{
 const a=valid(z.object({equipment_id:id,kind:z.enum(['SERVICE','BREAKDOWN','REPAIR']),description:z.string().optional(),meter_hours:nonneg.optional(),mechanic_user_id:id.optional(),cost_rupees:nonneg.default(0)}),req.body);
 const result=await tx(async c=>{
  const machine=first(await c.query('SELECT * FROM equipment WHERE id=$1 FOR UPDATE',[a.equipment_id]));
  const task=(await c.query('INSERT INTO maintenance(equipment_id,kind,description,meter_hours,mechanic_user_id,cost_paise) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',[machine.id,a.kind,a.description??null,a.meter_hours??null,a.mechanic_user_id??null,paise(a.cost_rupees)])).rows[0];
  if(a.kind==='BREAKDOWN')await c.query("UPDATE equipment SET status='MAINTENANCE' WHERE id=$1",[machine.id]);
  return task;
 });res.status(201).json(result);
}));
r.patch('/maintenance/:id/close',staff,asyncHandler(async(req,res)=>{
 const task=await tx(async c=>{
  const m=first(await c.query('SELECT * FROM maintenance WHERE id=$1 FOR UPDATE',[valid(id,req.params.id)]));
  if(m.status==='CLOSED')fail(409,'Already closed');
  const updated=(await c.query("UPDATE maintenance SET status='CLOSED',closed_at=now() WHERE id=$1 RETURNING *",[m.id])).rows[0];
  if(m.kind==='SERVICE')await c.query('UPDATE equipment SET last_service_hours=COALESCE($2,engine_hours) WHERE id=$1',[m.equipment_id,m.meter_hours]);
  if(m.kind==='REPAIR'||m.kind==='BREAKDOWN')await c.query("UPDATE equipment SET status='AVAILABLE' WHERE id=$1 AND NOT EXISTS(SELECT 1 FROM maintenance WHERE equipment_id=$1 AND kind='BREAKDOWN' AND status!='CLOSED')",[m.equipment_id]);
  return updated;
 });res.json(task);
}));
r.get('/maintenance/due',staff,asyncHandler(async(_req,res)=>res.json((await query('SELECT * FROM equipment WHERE service_interval_hours IS NOT NULL AND engine_hours-last_service_hours >= service_interval_hours ORDER BY id')).rows)));
r.get('/spare-parts',staff,asyncHandler(async(_req,res)=>res.json((await query('SELECT * FROM spare_parts ORDER BY id')).rows)));
r.post('/spare-parts',staff,asyncHandler(async(req,res)=>{
 const a=valid(z.object({sku:text,name:text,quantity:z.coerce.number().int().nonnegative().default(0),reorder_level:z.coerce.number().int().nonnegative().default(0),unit_cost_rupees:nonneg.default(0)}),req.body);
 res.status(201).json((await query('INSERT INTO spare_parts(sku,name,quantity,reorder_level,unit_cost_paise) VALUES($1,$2,$3,$4,$5) RETURNING *',[a.sku,a.name,a.quantity,a.reorder_level,paise(a.unit_cost_rupees)])).rows[0]);
}));
r.post('/invoices',staff,asyncHandler(async(req,res)=>{
 const a=valid(z.object({booking_id:id}),req.body);
 const invoice=await tx(async c=>{
  const b=first(await c.query('SELECT b.*,e.rate_paise,e.billing_unit,f.group_id FROM bookings b JOIN equipment e ON e.id=b.equipment_id JOIN farmers f ON f.id=b.farmer_id WHERE b.id=$1 FOR UPDATE OF b',[a.booking_id]));
  if(b.status!=='COMPLETED')fail(409,'Complete job before invoicing');
  const job=first(await c.query('SELECT * FROM jobs WHERE booking_id=$1',[b.id]));
  if(!job.farmer_confirmed)fail(409,'Farmer confirmation required');
  if(b.billing_unit==='DAY')fail(400,'Daily tool rentals need the separate checkout flow');
  const subtotal=charge(Number(b.rate_paise),b.billing_unit,{hours:Number(job.billable_hours),acres:Number(job.area_acres)});
  let discount=0;
  if(b.group_id){const group=first(await c.query('SELECT discount_percent FROM farmer_groups WHERE id=$1',[b.group_id]));discount=Math.round(subtotal*Number(group.discount_percent)/100);}
  return (await c.query('INSERT INTO invoices(booking_id,farmer_id,subtotal_paise,discount_paise,total_paise) VALUES($1,$2,$3,$4,$5) RETURNING *',[b.id,b.farmer_id,subtotal,discount,subtotal-discount])).rows[0];
 });res.status(201).json(invoice);
}));
r.get('/invoices',staff,asyncHandler(async(_req,res)=>res.json((await query("SELECT i.*,i.total_paise-COALESCE(p.paid,0) AS outstanding_paise FROM invoices i LEFT JOIN(SELECT invoice_id,SUM(amount_paise) paid FROM payments GROUP BY invoice_id)p ON p.invoice_id=i.id ORDER BY i.id DESC LIMIT 500")).rows)));
r.post('/payments',staff,asyncHandler(async(req,res)=>{
 const a=valid(z.object({invoice_id:id,amount_rupees:z.coerce.number().positive(),method:z.enum(['CASH','UPI','CARD','BANK']),reference:z.string().optional()}),req.body);
 const payment=await tx(async c=>{
  const i=first(await c.query('SELECT * FROM invoices WHERE id=$1 FOR UPDATE',[a.invoice_id]));
  const paid=Number((await c.query('SELECT COALESCE(SUM(amount_paise),0) AS paid FROM payments WHERE invoice_id=$1',[i.id])).rows[0].paid);
  const amount=paise(a.amount_rupees);
  if(amount>Number(i.total_paise)-paid)fail(409,'Payment exceeds outstanding balance');
  const p=(await c.query('INSERT INTO payments(invoice_id,amount_paise,method,reference) VALUES($1,$2,$3,$4) RETURNING *',[i.id,amount,a.method,a.reference??null])).rows[0];
  await c.query('UPDATE invoices SET status=$2 WHERE id=$1',[i.id,paid+amount===Number(i.total_paise)?'PAID':'PARTIAL']);
  return p;
 });res.status(201).json(payment);
}));
r.post('/expenses',staff,asyncHandler(async(req,res)=>{
 const a=valid(z.object({equipment_id:id.optional(),category:text,amount_rupees:nonneg}),req.body);
 res.status(201).json((await query('INSERT INTO expenses(equipment_id,category,amount_paise) VALUES($1,$2,$3) RETURNING *',[a.equipment_id??null,a.category,paise(a.amount_rupees)])).rows[0]);
}));
r.get('/analytics/overview',owner,asyncHandler(async(_req,res)=>{
 const collected=(await query('SELECT COALESCE(SUM(amount_paise),0) AS collected_paise FROM payments')).rows[0];
 const outstanding=(await query('SELECT COALESCE(SUM(i.total_paise-COALESCE(p.paid,0)),0) AS outstanding_paise FROM invoices i LEFT JOIN(SELECT invoice_id,SUM(amount_paise) paid FROM payments GROUP BY invoice_id)p ON p.invoice_id=i.id')).rows[0];
 const runningCosts=(await query('SELECT COALESCE((SELECT SUM(cost_paise) FROM fuel_logs),0)+COALESCE((SELECT SUM(cost_paise) FROM maintenance),0)+COALESCE((SELECT SUM(amount_paise) FROM expenses),0) AS running_cost_paise')).rows[0];
 const machineRevenue=(await query('SELECT e.id,e.code,e.name,COALESCE(SUM(i.total_paise),0) AS invoiced_paise FROM equipment e LEFT JOIN bookings b ON b.equipment_id=e.id LEFT JOIN invoices i ON i.booking_id=b.id GROUP BY e.id ORDER BY invoiced_paise DESC')).rows;
 const villageDues=(await query('SELECT v.name AS village,COALESCE(SUM(i.total_paise-COALESCE(p.paid,0)),0) AS dues_paise FROM invoices i JOIN farmers f ON f.id=i.farmer_id LEFT JOIN villages v ON v.id=f.village_id LEFT JOIN(SELECT invoice_id,SUM(amount_paise) paid FROM payments GROUP BY invoice_id)p ON p.invoice_id=i.id GROUP BY v.name ORDER BY dues_paise DESC')).rows;
 res.json({collected,outstanding,runningCosts,machineRevenue,villageDues});
}));
export default r;
