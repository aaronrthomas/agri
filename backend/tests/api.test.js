import test from 'node:test';
import assert from 'node:assert/strict';
const base=process.env.TEST_API_URL;
test('rental workflow against dedicated test database',{skip:!base},async()=>{
 let token;
 async function call(method,path,body,status=200,auth=true){
 const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(auth&&token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;
 }
 await call('GET','/health');
 await call('GET','/api/farmers',undefined,401,false);
 await call('POST','/api/auth/login',{email:process.env.ADMIN_EMAIL,password:'wrong'},401,false);
 token=(await call('POST','/api/auth/login',{email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD},201,false)).token;
 await call('POST','/api/farmers',{},400);
 const f=await call('POST','/api/farmers',{name:'Test farmer',phone:'1234567890',village:'Test'},201);
 const e=await call('POST','/api/equipment',{name:'Test tractor',category:'tractor',billing_unit:'hour',rate_paise:100000},201);
 const e2=await call('POST','/api/equipment',{name:'Other tractor',category:'tractor',billing_unit:'hour',rate_paise:100000},201);
 const start=new Date(Date.now()+86400000).toISOString(),end=new Date(Date.now()+93600000).toISOString();
 const body={farmer_id:f.id,equipment_id:e.id,start_at:start,end_at:end};
 const b=await call('POST','/api/bookings',body,201),b2=await call('POST','/api/bookings',body,201);
 await call('PATCH','/api/bookings/'+b.id,{status:'confirmed'});
 await call('PATCH','/api/bookings/'+b2.id,{status:'confirmed'},409);
 await call('PATCH','/api/equipment/'+e.id,{rate_paise:200000});
 await call('POST','/api/maintenance',{equipment_id:e.id,kind:'breakdown'},201);
 assert.ok((await call('GET','/api/alerts/maintenance')).some(x=>x.id===b.id));
 await call('POST','/api/maintenance',{equipment_id:e.id,kind:'repair'},201);
 await call('PATCH','/api/bookings/'+b.id+'/reschedule',{start_at:start,end_at:end,equipment_id:e.id});
 await call('PATCH','/api/bookings/'+b.id,{status:'in_progress'});
 const j=await call('POST','/api/jobs/'+b.id+'/complete',{start_meter:100,end_meter:102,farmer_confirmed:true},201);
 await call('POST','/api/fuel-logs',{equipment_id:e2.id,job_id:j.id,litres:5,cost_paise:100},400);
 const i=await call('POST','/api/invoices',{booking_id:b.id},201);
 assert.equal(Number(i.total_paise),200000);
 await call('POST','/api/payments',{invoice_id:i.id,amount_paise:100000,method:'cash'},201);
 await call('POST','/api/payments',{invoice_id:i.id,amount_paise:100001,method:'cash'},409);
 await call('DELETE','/api/farmers/'+f.id,undefined,409);
});
