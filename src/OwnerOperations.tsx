import { useEffect, useMemo, useState } from 'react'
import { supabase } from './lib/supabase'
import { ChefHat, ClipboardList, Users, BarChart3, Gift, RefreshCw, Clock3, Search, Sparkles, CalendarDays, MessageSquare, Tag, Palette, Globe2, History } from 'lucide-react'
import BusinessInsights from './BusinessInsights'
import ReservationsDashboard from './Reservations'
import MarketingOffers from './MarketingOffers'
import CreativeStudio from './CreativeStudio'
import WebsiteSettingsEditor from './WebsiteSettingsEditor'
import GlobalCommandCentre from './GlobalCommandCentre'
import AICopilot from './AICopilot'

type Cafe = { id:string; name:string; slug?:string }
type Branch = { id:string; name:string }
type Staff = { id:string; full_name:string; phone:string|null; role:string; active:boolean; branch_id:string|null; auth_user_id:string|null; invite_email:string|null }
type OrderItem = { id:string; item_name_snapshot:string; quantity:number; unit_price_paise:number; unit_cost_paise:number|null; line_total_paise:number }
type Order = { id:string; order_number:number; status:string; order_type:string; total_paise:number; discount_paise:number; created_at:string; customer_name:string|null; customer_phone:string|null; table_id:string|null; order_items:OrderItem[] }
type DiningTable = { id:string; table_name:string; assigned_waiter_id:string|null; floor_position:number }
type Loyalty = { id:string; customer_name:string; customer_phone:string; points_balance:number; total_orders:number; total_spend_paise:number }
type Shift = { id:string; staff_id:string; starts_at:string; ends_at:string }
type Attendance = { id:string; staff_id:string; check_in_at:string; check_out_at:string|null }
type LeaveRequest = { id:string; staff_id:string; starts_on:string; ends_on:string; reason:string; status:string }
type Feedback = { id:string; order_id:string; rating:number; comment:string|null; created_at:string; orders:{order_number:number;branch_id:string}|null }
type ActivityEvent = { id:string; entity_type:string; entity_id:string; action:string; summary:string; changed_fields:string[]; created_at:string; actor_id:string|null; branch_id:string|null }

const money=(paise:number)=>'₹'+(paise/100).toLocaleString('en-IN',{maximumFractionDigits:2})
const roleNames=['waiter','kitchen','manager','cashier']
const tabs=[['command','Global command centre',Globe2],['ai','AI business copilot',Sparkles],['kitchen','Kitchen display',ChefHat],['waiter','Waiter floor',ClipboardList],['staff','Staff & shifts',Users],['analytics','Analytics',BarChart3],['loyalty','Customer loyalty',Gift],['insights','Business insights',Sparkles],['reservations','Reservations & waitlist',CalendarDays],['feedback','Guest feedback',MessageSquare],['marketing','Offers & promo codes',Tag],['creative','Creative Studio',Palette],['website','Website settings',Globe2],['activity','Activity log',History]] as const

export default function OwnerOperations({cafes}:{cafes:Cafe[]}) {
 const [tab,setTab]=useState<(typeof tabs)[number][0]>('kitchen')
 const [cafeId,setCafeId]=useState('')
 const [branches,setBranches]=useState<Branch[]>([])
 const [branchId,setBranchId]=useState('')
 const [staff,setStaff]=useState<Staff[]>([])
 const [orders,setOrders]=useState<Order[]>([])
 const [tables,setTables]=useState<DiningTable[]>([])
 const [dragTableId,setDragTableId]=useState('')
 const [loyalty,setLoyalty]=useState<Loyalty[]>([])
 const [shifts,setShifts]=useState<Shift[]>([])
 const [attendanceRows,setAttendanceRows]=useState<Attendance[]>([])
 const [leaveRequests,setLeaveRequests]=useState<LeaveRequest[]>([])
 const [feedbackRows,setFeedbackRows]=useState<Feedback[]>([])
 const [activityRows,setActivityRows]=useState<ActivityEvent[]>([])
 const [leaveStaff,setLeaveStaff]=useState('')
 const [leaveStart,setLeaveStart]=useState('')
 const [leaveEnd,setLeaveEnd]=useState('')
 const [leaveReason,setLeaveReason]=useState('')
 const [loading,setLoading]=useState(false)
 const [message,setMessage]=useState('')
 const [staffName,setStaffName]=useState('')
 const [staffPhone,setStaffPhone]=useState('')
 const [staffEmail,setStaffEmail]=useState('')
 const [staffInviteCode,setStaffInviteCode]=useState('')
 const [staffRole,setStaffRole]=useState('waiter')
 const [staffBranch,setStaffBranch]=useState('')
 const [busy,setBusy]=useState(false)
 const [shiftStaff,setShiftStaff]=useState('')
 const [shiftStart,setShiftStart]=useState('')
 const [shiftEnd,setShiftEnd]=useState('')
 const [loyaltySearch,setLoyaltySearch]=useState('')
 const [redeemAccount,setRedeemAccount]=useState('')
 const [redeemPoints,setRedeemPoints]=useState('')
 const [analyticsRange,setAnalyticsRange]=useState<'today'|'7days'|'30days'|'year'>('7days')

 useEffect(()=>{if(!cafeId&&cafes.length)setCafeId(cafes[0].id)},[cafes,cafeId])
 useEffect(()=>{
  if(!supabase||!cafeId){setBranches([]);setBranchId('');return}
  let live=true
  void supabase.from('branches').select('id,name').eq('cafe_id',cafeId).eq('active',true).order('created_at').then(({data,error})=>{
   if(!live)return
   if(error){setMessage(error.message);return}
   const rows=(data||[]) as Branch[]
   setBranches(rows);setBranchId(old=>rows.some(x=>x.id===old)?old:(rows[0]?.id||''))
  })
  return()=>{live=false}
 },[cafeId])
 useEffect(()=>{void refresh()},[cafeId,branchId])
 useEffect(()=>{
  if(!supabase||!cafeId||!branchId)return
  const channel=supabase.channel('Rivantoq-operations-'+cafeId+'-'+branchId)
   .on('postgres_changes',{event:'*',schema:'public',table:'orders',filter:'cafe_id=eq.'+cafeId},()=>void refresh())
   .subscribe()
  const timer=window.setInterval(()=>void refresh(),12000)
  return()=>{window.clearInterval(timer);void supabase?.removeChannel(channel)}
 },[cafeId,branchId])

 async function refresh(){
  if(!supabase||!cafeId||!branchId)return
  setLoading(true);setMessage('')
  const results=await Promise.all([
   supabase.from('staff_members').select('id,full_name,phone,role,active,branch_id,auth_user_id,invite_email').eq('cafe_id',cafeId).order('full_name'),
   supabase.from('orders').select('id,order_number,status,order_type,total_paise,discount_paise,created_at,customer_name,customer_phone,table_id,order_items(id,item_name_snapshot,quantity,unit_price_paise,unit_cost_paise,line_total_paise)').eq('cafe_id',cafeId).eq('branch_id',branchId).order('created_at',{ascending:false}).limit(1000),
   supabase.from('dining_tables').select('id,table_name,assigned_waiter_id,floor_position').eq('cafe_id',cafeId).eq('branch_id',branchId).eq('active',true).order('floor_position').order('created_at'),
   supabase.from('customer_loyalty_accounts').select('id,customer_name,customer_phone,points_balance,total_orders,total_spend_paise').eq('cafe_id',cafeId).order('updated_at',{ascending:false}).limit(250),
   supabase.from('staff_shifts').select('id,staff_id,starts_at,ends_at').eq('cafe_id',cafeId).eq('branch_id',branchId).gte('ends_at',new Date().toISOString()).order('starts_at').limit(30),
   supabase.from('staff_attendance').select('id,staff_id,check_in_at,check_out_at').eq('cafe_id',cafeId).order('check_in_at',{ascending:false}).limit(30),
   supabase.from('staff_leave_requests').select('id,staff_id,starts_on,ends_on,reason,status').eq('cafe_id',cafeId).order('created_at',{ascending:false}).limit(50),
   supabase.from('order_feedback').select('id,order_id,rating,comment,created_at,orders!inner(order_number,branch_id)').eq('cafe_id',cafeId).eq('orders.branch_id',branchId).order('created_at',{ascending:false}).limit(100),
   supabase.from('activity_audit_logs').select('id,entity_type,entity_id,action,summary,changed_fields,created_at,actor_id,branch_id').eq('cafe_id',cafeId).or('branch_id.is.null,branch_id.eq.'+branchId).order('created_at',{ascending:false}).limit(150)
  ])
  setLoading(false)
  const err=results.find(x=>x.error)?.error
  if(err){setMessage(err.message);return}
  setStaff((results[0].data||[]) as Staff[])
  setOrders((results[1].data||[]) as unknown as Order[])
  setTables((results[2].data||[]) as DiningTable[])
  setLoyalty((results[3].data||[]) as Loyalty[])
  setShifts((results[4].data||[]) as Shift[])
  setAttendanceRows((results[5].data||[]) as Attendance[])
  setLeaveRequests((results[6].data||[]) as LeaveRequest[])
  setFeedbackRows((results[7].data||[]) as unknown as Feedback[])
  setActivityRows((results[8].data||[]) as ActivityEvent[])
 }
 const activeOrders=useMemo(()=>orders.filter(o=>!['completed','cancelled'].includes(o.status)),[orders])
 const kitchenOrders=useMemo(()=>activeOrders.filter(o=>['pending','accepted','preparing','ready'].includes(o.status)),[activeOrders])
 const filteredLoyalty=useMemo(()=>loyalty.filter(x=>(x.customer_name+' '+x.customer_phone).toLowerCase().includes(loyaltySearch.toLowerCase().trim())),[loyalty,loyaltySearch])
 const rangeStart=new Date()
 if(analyticsRange==='today')rangeStart.setHours(0,0,0,0)
 else if(analyticsRange==='7days')rangeStart.setDate(rangeStart.getDate()-7)
 else if(analyticsRange==='30days')rangeStart.setDate(rangeStart.getDate()-30)
 else rangeStart.setFullYear(rangeStart.getFullYear()-1)
 const rangeOrders=orders.filter(o=>new Date(o.created_at)>=rangeStart)
 const completed=rangeOrders.filter(o=>o.status==='completed')
 const totalValue=completed.reduce((s,o)=>s+Number(o.total_paise||0),0)
 const profitOrders=completed.filter(o=>(o.order_items||[]).length>0&&o.order_items.every(item=>item.unit_cost_paise!==null&&item.unit_cost_paise!==undefined))
 const estimatedGrossProfit=profitOrders.reduce((sum,order)=>sum+order.order_items.reduce((orderProfit,item)=>orderProfit+(Number(item.unit_price_paise)-Number(item.unit_cost_paise))*item.quantity,0)-Number(order.discount_paise||0),0)
 const topItems=useMemo(()=>{
  const counts=new Map<string,number>()
  for(const order of rangeOrders)for(const item of order.order_items||[])counts.set(item.item_name_snapshot,(counts.get(item.item_name_snapshot)||0)+item.quantity)
  return [...counts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6)
 },[rangeOrders])
 const hourCounts=useMemo(()=>{
  const counts=Array.from({length:24},()=>0)
  for(const o of rangeOrders)counts[new Date(o.created_at).getHours()]++
  return counts
 },[rangeOrders])
 const maxHour=Math.max(1,...hourCounts)

 async function addStaff(e:React.FormEvent){
  e.preventDefault()
  if(!supabase||!cafeId||!staffName.trim()||!staffEmail.trim())return
  setBusy(true);setMessage('')
  const {data:created,error}=await supabase.from('staff_members').insert({cafe_id:cafeId,branch_id:staffBranch||branchId,full_name:staffName.trim(),phone:staffPhone.trim()||null,role:staffRole}).select('id').single()
  if(error||!created){setBusy(false);setMessage(error?.message||'Could not create the staff profile.');return}
  const bytes=new Uint8Array(32);window.crypto.getRandomValues(bytes)
  const token=Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('')
  const {error:inviteError}=await supabase.rpc('create_staff_invite',{p_staff_id:created.id,p_email:staffEmail.trim(),p_token:token})
  setBusy(false)
  if(inviteError){setMessage('Staff profile created, but invitation failed: '+inviteError.message);await refresh();return}
  setStaffInviteCode(token);setStaffName('');setStaffPhone('');setStaffEmail('');setMessage('Staff profile created. Share this one-time invitation code with the staff member; it expires in 7 days.');await refresh()
 }
 async function toggleStaff(person:Staff){
  if(!supabase)return
  setBusy(true);const {error}=await supabase.from('staff_members').update({active:!person.active}).eq('id',person.id).eq('cafe_id',cafeId)
  setBusy(false);if(error)setMessage(error.message);else await refresh()
 }
 async function createLeave(e:React.FormEvent){
  e.preventDefault()
  if(!supabase||!leaveStaff||!leaveStart||!leaveEnd||!leaveReason.trim())return
  setBusy(true);const {error}=await supabase.from('staff_leave_requests').insert({cafe_id:cafeId,staff_id:leaveStaff,starts_on:leaveStart,ends_on:leaveEnd,reason:leaveReason.trim()})
  setBusy(false);if(error)setMessage(error.message);else{setMessage('Leave request added for review.');setLeaveReason('');await refresh()}
 }
 async function reviewLeave(request:LeaveRequest,status:'approved'|'rejected'){
  if(!supabase)return
  setBusy(true);const {error}=await supabase.from('staff_leave_requests').update({status,reviewed_at:new Date().toISOString()}).eq('id',request.id).eq('cafe_id',cafeId)
  setBusy(false);if(error)setMessage(error.message);else await refresh()
 }
 function exportAttendance(){
  const rows=[['Staff','Check in','Check out','Minutes'],...attendanceRows.map(row=>{const start=new Date(row.check_in_at),end=row.check_out_at?new Date(row.check_out_at):new Date();return [staff.find(s=>s.id===row.staff_id)?.full_name||'Staff',start.toISOString(),row.check_out_at?end.toISOString():'Open',String(Math.max(0,Math.round((end.getTime()-start.getTime())/60000)))]})]
  const csv=rows.map(row=>row.map(value=>'"'+String(value).replace(/"/g,'""')+'"').join(',')).join('\\n')
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='Rivantoq-attendance-report.csv';link.click();URL.revokeObjectURL(url)
 }
 async function createShift(e:React.FormEvent){
  e.preventDefault()
  if(!supabase||!shiftStaff||!shiftStart||!shiftEnd)return
  setBusy(true);const {error}=await supabase.from('staff_shifts').insert({cafe_id:cafeId,branch_id:branchId,staff_id:shiftStaff,starts_at:new Date(shiftStart).toISOString(),ends_at:new Date(shiftEnd).toISOString()})
  setBusy(false);if(error)setMessage(error.message);else{setMessage('Shift saved.');setShiftStart('');setShiftEnd('');await refresh()}
 }
 async function attendance(person:Staff,kind:'in'|'out'){
  if(!supabase)return
  setBusy(true);setMessage('')
  if(kind==='in'){
   const {error}=await supabase.from('staff_attendance').insert({cafe_id:cafeId,staff_id:person.id,check_in_at:new Date().toISOString()})
   if(error)setMessage(error.message);else setMessage(person.full_name+' checked in.')
  }else{
   const {data,error}=await supabase.from('staff_attendance').select('id').eq('cafe_id',cafeId).eq('staff_id',person.id).is('check_out_at',null).order('check_in_at',{ascending:false}).limit(1).maybeSingle()
   if(error)setMessage(error.message)
   else if(!data)setMessage('No open attendance session found.')
   else{const result=await supabase.from('staff_attendance').update({check_out_at:new Date().toISOString()}).eq('id',data.id);setMessage(result.error?.message||person.full_name+' checked out.')}
  }
  setBusy(false)
  await refresh()
 }
 async function setOrderStatus(order:Order,status:string){
  if(!supabase)return
  setBusy(true);const {error}=await supabase.from('orders').update({status}).eq('id',order.id).eq('cafe_id',cafeId)
  setBusy(false);if(error)setMessage(error.message);else await refresh()
 }
 async function assignWaiter(table:DiningTable,staffId:string){
  if(!supabase)return
  setBusy(true);const {error}=await supabase.from('dining_tables').update({assigned_waiter_id:staffId||null}).eq('id',table.id).eq('cafe_id',cafeId)
  setBusy(false);if(error)setMessage(error.message);else await refresh()
 }
 async function moveFloorTable(target:DiningTable){
  if(!supabase||!dragTableId||dragTableId===target.id||busy)return
  const source=tables.find(table=>table.id===dragTableId)
  setDragTableId('')
  if(!source)return
  setBusy(true);setMessage('')
  const first=await supabase.from('dining_tables').update({floor_position:target.floor_position}).eq('id',source.id).eq('cafe_id',cafeId)
  if(first.error){setBusy(false);setMessage(first.error.message);return}
  const second=await supabase.from('dining_tables').update({floor_position:source.floor_position}).eq('id',target.id).eq('cafe_id',cafeId)
  setBusy(false)
  if(second.error){setMessage('Table order partially updated. Refreshing the floor plan.');await refresh();return}
  setMessage('Floor plan updated.');await refresh()
 }
 function exportAnalytics(){
  const rows=[['Order number','Status','Order type','Created at','Total rupees','Estimated item gross profit rupees'],...rangeOrders.map(o=>{const tracked=(o.order_items||[]).length>0&&o.order_items.every(item=>item.unit_cost_paise!==null&&item.unit_cost_paise!==undefined);const profit=tracked?o.order_items.reduce((sum,item)=>sum+(Number(item.unit_price_paise)-Number(item.unit_cost_paise))*item.quantity,0)-Number(o.discount_paise||0):'';return [String(o.order_number),o.status,o.order_type,new Date(o.created_at).toISOString(),(o.total_paise/100).toFixed(2),profit===''?'':(profit/100).toFixed(2)]})]
  const csv=rows.map(row=>row.map(value=>'\"'+String(value).replace(/\"/g,'\"\"')+'\"').join(',')).join('\n')
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='Rivantoq-analytics.csv';link.click();URL.revokeObjectURL(url)
 }
 async function redeem(){
  if(!supabase||!redeemAccount)return
  const points=Math.floor(Number(redeemPoints))
  if(!Number.isFinite(points)||points<=0){setMessage('Enter a valid number of points.');return}
  setBusy(true);const {error}=await supabase.rpc('redeem_customer_loyalty_points',{p_account_id:redeemAccount,p_points:points})
  setBusy(false);if(error)setMessage(error.message);else{setMessage('Reward redemption recorded.');setRedeemPoints('');await refresh()}
 }

 return <section style={{marginTop:24,border:'1px solid #e7e5e4',borderRadius:18,background:'#fff',padding:18}}>
  <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap'}}>
   <div><span style={{fontSize:10,fontWeight:800,letterSpacing:1.4,color:'#047857'}}>Rivantoq OPERATIONS SUITE</span><h2 style={{fontSize:21,margin:'5px 0'}}>Service & growth workspace</h2><p style={{fontSize:12,color:'#78716c',margin:0}}>Kitchen, floor, team, performance and returning guests.</p></div>
   <button type="button" className="outline-btn" style={{width:'auto',padding:'9px 12px'}} onClick={()=>void refresh()} disabled={loading}><RefreshCw size={14}/>{loading?'Refreshing':'Refresh'}</button>
  </div>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:10,marginTop:15}}>
   <label style={{fontSize:11}}>Restaurant<select value={cafeId} onChange={e=>setCafeId(e.target.value)} style={{display:'block',width:'100%',padding:10,border:'1px solid #d6d3d1',borderRadius:8,marginTop:5,background:'#fff'}}><option value="">Choose restaurant</option>{cafes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   <label style={{fontSize:11}}>Branch<select value={branchId} onChange={e=>setBranchId(e.target.value)} style={{display:'block',width:'100%',padding:10,border:'1px solid #d6d3d1',borderRadius:8,marginTop:5,background:'#fff'}}>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
  </div>
  <div style={{display:'flex',gap:7,flexWrap:'wrap',marginTop:16}}>
   {tabs.map(([id,label,Icon])=><button key={id} type="button" onClick={()=>setTab(id)} className={tab===id?'btn':'outline-btn'} style={{width:'auto',padding:'9px 12px',fontSize:11}}><Icon size={14}/>{label}</button>)}
  </div>
  {message&&<p role="status" style={{padding:10,borderRadius:9,background:'#f0fdf4',color:'#166534',fontSize:12,overflowWrap:'anywhere'}}>{message}</p>}
  {!cafeId||!branchId?<p style={{fontSize:12,color:'#78716c',padding:18}}>Select an approved restaurant and branch to load operations.</p>:<>
  {tab==='activity'&&<div style={{marginTop:18}}>
   <div style={{display:'flex',justifyContent:'space-between',gap:10,alignItems:'center',flexWrap:'wrap'}}><div><h3 style={{margin:'0 0 5px',fontSize:17}}>Restaurant activity log</h3><p style={{fontSize:11,color:'#78716c',margin:0}}>Recent operational changes for this restaurant and selected branch. Sensitive customer and staff details are not stored in the log.</p></div><span style={{fontSize:11,color:'#78716c'}}>{activityRows.length} recent events</span></div>
   <div style={{display:'grid',gap:8,marginTop:13}}>{activityRows.map(event=><article key={event.id} style={{display:'flex',gap:10,alignItems:'flex-start',padding:12,border:'1px solid #e7e5e4',borderRadius:11,background:'#fff'}}><span style={{display:'grid',placeItems:'center',width:34,height:34,flexShrink:0,borderRadius:10,background:event.action==='DELETE'?'#fef2f2':'#ecfdf5',color:event.action==='DELETE'?'#b91c1c':'#047857'}}><History size={16}/></span><div style={{flex:1,minWidth:0}}><b style={{fontSize:12}}>{event.summary}</b><div style={{fontSize:10,color:'#78716c',marginTop:4}}>{event.entity_type.replace(/_/g,' ')} · {event.actor_id?'Signed-in team action':'Guest or automated action'} · {new Date(event.created_at).toLocaleString()}</div>{event.changed_fields?.length>0&&<div style={{fontSize:10,color:'#57534e',marginTop:4}}>Changed: {event.changed_fields.join(', ').replace(/_/g,' ')}</div>}</div><span style={{fontSize:9,fontWeight:800,color:event.action==='DELETE'?'#b91c1c':'#047857'}}>{event.action}</span></article>)}{!activityRows.length&&<p style={{fontSize:12,color:'#78716c',padding:18,textAlign:'center',border:'1px dashed #d6d3d1',borderRadius:11}}>No activity has been recorded for this branch yet. New menu, order, team and service changes will appear here.</p>}</div>
  </div>}
  {tab==='reservations'&&<ReservationsDashboard cafeId={cafeId} branchId={branchId} cafeSlug={cafes.find(c=>c.id===cafeId)?.slug||''}/>}
  {tab==='marketing'&&<MarketingOffers cafeId={cafeId} branchId={branchId} branches={branches}/>}
  {tab==='creative'&&<CreativeStudio cafeId={cafeId} branchId={branchId} cafeName={cafes.find(c=>c.id===cafeId)?.name||'Your café'}/>}
  {tab==='website'&&<WebsiteSettingsEditor cafeId={cafeId} branchId={branchId} branches={branches}/>}
  {tab==='kitchen'&&<div id='Rivantoq-kitchen-display' style={{marginTop:18,background:'#fff',padding:4}}>
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'}}><h3 style={{margin:0,fontSize:17}}>Kitchen display · {kitchenOrders.length} active</h3><div style={{display:'flex',gap:8,alignItems:'center'}}><span style={{fontSize:11,color:'#78716c'}}>Auto-refreshes every 12 seconds</span><button type='button' className='outline-btn' style={{width:'auto',padding:'7px 9px'}} onClick={()=>{const el=document.getElementById('Rivantoq-kitchen-display');if(el?.requestFullscreen)void el.requestFullscreen().catch(()=>setMessage('Full-screen mode was blocked by this browser.'))}}>Full screen</button></div></div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(250px,1fr))',gap:12,marginTop:12}}>
    {kitchenOrders.map(order=>{const age=Math.max(0,Math.floor((Date.now()-new Date(order.created_at).getTime())/60000));return <article key={order.id} style={{border:'1px solid #e7e5e4',borderRadius:14,padding:14,borderTop:'4px solid '+(age>=15?'#dc2626':order.status==='ready'?'#059669':'#d97706')}}>
     <div style={{display:'flex',justifyContent:'space-between',gap:8}}><b style={{fontSize:16}}>Order #{order.order_number}</b><span style={{fontSize:10,fontWeight:800,color:age>=15?'#b91c1c':'#78716c'}}><Clock3 size={12} style={{display:'inline',verticalAlign:'middle'}}/> {age} min</span></div>
     <p style={{fontSize:11,color:'#78716c',margin:'5px 0 10px'}}>{order.order_type.replace('_',' ')} · {new Date(order.created_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})} {age>=15?'· DELAYED':''}</p>
     <div style={{display:'grid',gap:7}}>{(order.order_items||[]).map(item=><div key={item.id} style={{display:'flex',justifyContent:'space-between',gap:8,fontSize:13}}><b>{item.quantity} ×</b><span style={{flex:1}}>{item.item_name_snapshot}</span></div>)}</div>
     <div style={{display:'flex',gap:7,marginTop:13}}>{order.status==='pending'&&<button className="btn" style={{flex:1,justifyContent:'center'}} disabled={busy} onClick={()=>void setOrderStatus(order,'accepted')}>Accept</button>}{['pending','accepted'].includes(order.status)&&<button className="btn" style={{flex:1,justifyContent:'center'}} disabled={busy} onClick={()=>void setOrderStatus(order,'preparing')}>Start prep</button>}{order.status==='preparing'&&<button className="btn" style={{flex:1,justifyContent:'center'}} disabled={busy} onClick={()=>void setOrderStatus(order,'ready')}>Mark ready</button>}{order.status==='ready'&&<span style={{fontSize:12,color:'#047857',fontWeight:800,alignSelf:'center'}}>Ready for service</span>}</div>
    </article>})}
    {!kitchenOrders.length&&<p style={{fontSize:12,color:'#78716c',padding:20}}>No active kitchen orders right now.</p>}
   </div>
  </div>}
  {tab==='waiter'&&<div style={{marginTop:18}}>
   <h3 style={{margin:'0 0 5px',fontSize:17}}>Visual waiter floor plan</h3><p style={{fontSize:11,color:'#78716c'}}>Drag table tiles to arrange their positions, see live order status and assign waiters. The layout is saved per branch.</p>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:12,marginTop:12,padding:14,border:'1px dashed #cbd5e1',borderRadius:14,background:'#f8fafc'}}>
    {tables.map(table=>{const order=orders.filter(o=>o.table_id===table.id&&!['completed','cancelled'].includes(o.status)).sort((a,b)=>+new Date(b.created_at)-+new Date(a.created_at))[0];const assigned=staff.find(s=>s.id===table.assigned_waiter_id);return <article key={table.id} draggable={!busy} onDragStart={()=>setDragTableId(table.id)} onDragOver={e=>e.preventDefault()} onDrop={()=>void moveFloorTable(table)} onDragEnd={()=>setDragTableId('')} title="Drag this table tile onto another table to swap positions" style={{border:'1px solid '+(order?'#fbbf24':'#86efac'),borderRadius:14,padding:14,minHeight:142,background:order?'#fffbeb':'#f0fdf4',boxShadow:'0 2px 7px rgba(15,23,42,.04)',cursor:busy?'default':'grab',opacity:dragTableId===table.id ? 0.55 : 1}}>
     <div style={{display:'flex',justifyContent:'space-between',gap:8}}><b>{table.table_name}</b><span style={{fontSize:10,fontWeight:800,color:order?'#92400e':'#166534'}}>{order?order.status.toUpperCase():'AVAILABLE'}</span></div><small style={{display:'block',color:'#78716c',marginTop:4}}>↕ Drag to rearrange</small>
     {order&&<p style={{fontSize:11,margin:'7px 0'}}>Order #{order.order_number} · {money(order.total_paise)}</p>}
     <label style={{display:'grid',gap:5,fontSize:10,marginTop:9}}>Assigned waiter<select value={table.assigned_waiter_id||''} onChange={e=>void assignWaiter(table,e.target.value)} style={{padding:9,border:'1px solid #d6d3d1',borderRadius:8,background:'#fff'}}><option value="">Unassigned</option>{staff.filter(s=>s.active&&s.role==='waiter').map(s=><option key={s.id} value={s.id}>{s.full_name}</option>)}</select></label>
     {assigned&&<small style={{color:'#78716c',display:'block',marginTop:6}}>Assigned to {assigned.full_name}</small>}
    </article>})}
    {!tables.length&&<p style={{fontSize:12,color:'#78716c'}}>No active tables in this branch. Create tables in Tables & QR setup.</p>}
   </div>
   <h4 style={{fontSize:14,marginTop:20}}>Unassigned active orders</h4>
   {activeOrders.filter(o=>!o.table_id).slice(0,10).map(o=><p key={o.id} style={{fontSize:12,borderBottom:'1px solid #eee',padding:'7px 0'}}>#{o.order_number} · {o.order_type} · {o.status}</p>)}
  </div>}
  {tab==='staff'&&<div style={{marginTop:18}}>
   <h3 style={{margin:'0 0 10px',fontSize:17}}>Staff directory & attendance</h3>
   <form onSubmit={addStaff} style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:9,padding:13,background:'#f8faf9',borderRadius:12}}>
    <input required value={staffName} onChange={e=>setStaffName(e.target.value)} maxLength={100} placeholder="Staff full name" style={{padding:10,border:'1px solid #d6d3d1',borderRadius:8}}/>
    <input value={staffPhone} onChange={e=>setStaffPhone(e.target.value)} maxLength={20} placeholder="Phone (optional)" style={{padding:10,border:'1px solid #d6d3d1',borderRadius:8}}/>
    <input required type="email" value={staffEmail} onChange={e=>setStaffEmail(e.target.value)} maxLength={254} placeholder="Staff login email" style={{padding:10,border:'1px solid #d6d3d1',borderRadius:8}}/>
    <select value={staffRole} onChange={e=>setStaffRole(e.target.value)} style={{padding:10,border:'1px solid #d6d3d1',borderRadius:8}}>{roleNames.map(r=><option key={r} value={r}>{r[0].toUpperCase()+r.slice(1)}</option>)}</select>
    <select value={staffBranch||branchId} onChange={e=>setStaffBranch(e.target.value)} style={{padding:10,border:'1px solid #d6d3d1',borderRadius:8}}>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select>
    <button className="btn" disabled={busy||!staffEmail.trim()}>Add staff & create invite</button>
   </form>
   {staffInviteCode&&<div style={{marginTop:10,padding:13,border:'1px solid #fbbf24',background:'#fffbeb',borderRadius:11}}><b style={{fontSize:12}}>One-time staff invitation code</b><p style={{fontSize:11,color:'#78716c'}}>Send this code only to the staff member whose email you entered. They must create or sign in to a Rivantoq account with that same email. The code expires after 7 days and can be used once.</p><code style={{display:'block',overflowWrap:'anywhere',fontSize:12,padding:10,background:'#fff',borderRadius:8}}>{staffInviteCode}</code><button type="button" className="outline-btn" style={{width:'auto',padding:'8px 11px',marginTop:8}} onClick={()=>void navigator.clipboard?.writeText(staffInviteCode)}>Copy invitation code</button><button type="button" className="outline-btn" style={{width:'auto',padding:'8px 11px',marginTop:8,marginLeft:8}} onClick={()=>setStaffInviteCode('')}>Hide code</button></div>}
   <div style={{display:'grid',gap:8,marginTop:12}}>{staff.map(person=><article key={person.id} style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap',padding:11,border:'1px solid #e7e5e4',borderRadius:10}}>
    <div style={{flex:1,minWidth:130}}><b style={{fontSize:13}}>{person.full_name}</b><div style={{fontSize:10,color:'#78716c'}}>{person.role} · {person.phone||'No phone'} · {person.active?'Active':'Inactive'} · {person.auth_user_id?'Login active':person.invite_email?'Invite sent to '+person.invite_email:'No login invite'}</div></div>
    <button type="button" className="outline-btn" style={{width:'auto',padding:'7px 10px'}} disabled={busy||!person.active} onClick={()=>void attendance(person,'in')}>Check in</button>
    <button type="button" className="outline-btn" style={{width:'auto',padding:'7px 10px'}} disabled={busy} onClick={()=>void attendance(person,'out')}>Check out</button>
    <button type="button" className="outline-btn" style={{width:'auto',padding:'7px 10px'}} disabled={busy} onClick={()=>void toggleStaff(person)}>{person.active?'Deactivate':'Reactivate'}</button>
   </article>)}</div>
   <form onSubmit={createShift} style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:9,marginTop:16,padding:13,border:'1px solid #e7e5e4',borderRadius:12}}>
    <b style={{gridColumn:'1/-1',fontSize:13}}>Schedule a shift</b>
    <select required value={shiftStaff} onChange={e=>setShiftStaff(e.target.value)} style={{padding:10,border:'1px solid #d6d3d1',borderRadius:8}}><option value="">Select staff</option>{staff.filter(s=>s.active).map(s=><option key={s.id} value={s.id}>{s.full_name}</option>)}</select>
    <input required type="datetime-local" value={shiftStart} onChange={e=>setShiftStart(e.target.value)} style={{padding:10,border:'1px solid #d6d3d1',borderRadius:8}}/>
    <input required type="datetime-local" value={shiftEnd} onChange={e=>setShiftEnd(e.target.value)} style={{padding:10,border:'1px solid #d6d3d1',borderRadius:8}}/>
    <button className="btn" disabled={busy}>Save shift</button>
   </form>
   <h4 style={{fontSize:14,marginTop:18}}>Upcoming shifts</h4>
   <div style={{display:'grid',gap:7}}>{shifts.map(shift=>{const person=staff.find(s=>s.id===shift.staff_id);return <div key={shift.id} style={{display:'flex',justifyContent:'space-between',gap:8,padding:10,border:'1px solid #e7e5e4',borderRadius:9,fontSize:11}}><b>{person?.full_name||'Staff member'}</b><span>{new Date(shift.starts_at).toLocaleString()} – {new Date(shift.ends_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</span></div>})}{!shifts.length&&<p style={{fontSize:11,color:'#78716c'}}>No upcoming shifts scheduled.</p>}</div>
   <h4 style={{fontSize:14,marginTop:18}}>Leave management</h4>
   <form onSubmit={createLeave} style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:8,padding:12,border:'1px solid #e7e5e4',borderRadius:11}}><select required value={leaveStaff} onChange={e=>setLeaveStaff(e.target.value)} style={{padding:9,border:'1px solid #d6d3d1',borderRadius:8}}><option value=''>Select staff</option>{staff.map(s=><option key={s.id} value={s.id}>{s.full_name}</option>)}</select><input required type='date' value={leaveStart} onChange={e=>setLeaveStart(e.target.value)} style={{padding:9,border:'1px solid #d6d3d1',borderRadius:8}}/><input required type='date' min={leaveStart||undefined} value={leaveEnd} onChange={e=>setLeaveEnd(e.target.value)} style={{padding:9,border:'1px solid #d6d3d1',borderRadius:8}}/><input required maxLength={500} value={leaveReason} onChange={e=>setLeaveReason(e.target.value)} placeholder='Reason for leave' style={{padding:9,border:'1px solid #d6d3d1',borderRadius:8}}/><button className='btn' disabled={busy}>Add leave request</button></form>
   <div style={{display:'grid',gap:7,marginTop:10}}>{leaveRequests.map(request=><div key={request.id} style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap',padding:10,border:'1px solid #e7e5e4',borderRadius:9,fontSize:11}}><div style={{flex:1,minWidth:150}}><b>{staff.find(s=>s.id===request.staff_id)?.full_name||'Staff member'}</b><div>{request.starts_on} – {request.ends_on} · {request.reason}</div></div><b style={{textTransform:'capitalize'}}>{request.status}</b>{request.status==='pending'&&<><button type='button' className='btn' style={{width:'auto',padding:'7px 9px'}} disabled={busy} onClick={()=>void reviewLeave(request,'approved')}>Approve</button><button type='button' className='outline-btn' style={{width:'auto',padding:'7px 9px'}} disabled={busy} onClick={()=>void reviewLeave(request,'rejected')}>Reject</button></>}</div>)}</div>
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,marginTop:18}}><h4 style={{fontSize:14,margin:0}}>Attendance report · latest 30 records</h4><button type='button' className='outline-btn' style={{width:'auto',padding:'7px 9px'}} onClick={exportAttendance}>Export CSV</button></div>
   <div style={{display:'grid',gap:6,marginTop:8}}>{attendanceRows.map(row=>{const start=new Date(row.check_in_at),end=row.check_out_at?new Date(row.check_out_at):new Date();const mins=Math.max(0,Math.round((end.getTime()-start.getTime())/60000));return <div key={row.id} style={{display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap',padding:9,background:'#f8faf9',borderRadius:8,fontSize:10}}><b>{staff.find(s=>s.id===row.staff_id)?.full_name||'Staff member'}</b><span>{start.toLocaleString()} · {row.check_out_at?Math.floor(mins/60)+'h '+mins%60+'m':'Currently checked in'}</span></div>})}{!attendanceRows.length&&<p style={{fontSize:11,color:'#78716c'}}>No attendance records yet.</p>}</div>
   <p style={{fontSize:10,color:'#78716c',marginTop:10}}>Staff profiles, one-time email-bound invitation codes, role-restricted staff sign-in, shifts, attendance, leave and reports are managed here. Invite codes must be shared securely with the staff member; automated invitation emails are not configured.</p>
  </div>}
  {tab==='analytics'&&<div style={{marginTop:18}}>
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'}}><h3 style={{margin:0,fontSize:17}}>Sales & service analytics</h3><div style={{display:'flex',gap:7}}><select value={analyticsRange} onChange={e=>setAnalyticsRange(e.target.value as typeof analyticsRange)} style={{padding:8,border:'1px solid #d6d3d1',borderRadius:8}}><option value='today'>Today</option><option value='7days'>Last 7 days</option><option value='30days'>Last 30 days</option><option value='year'>Last year</option></select><button type='button' className='outline-btn' style={{width:'auto',padding:'8px 10px'}} onClick={exportAnalytics}>Export CSV</button></div></div><p style={{fontSize:11,color:'#78716c'}}>Based on up to the latest 1,000 orders for this branch. Revenue is completed order value, not verified payment settlement. Estimated item gross profit uses the preparation-cost snapshot saved when each order was placed; it excludes rent, wages, utilities and other overheads.</p>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(140px,1fr))',gap:10,marginTop:12}}>
    {[['Orders in range',rangeOrders.length],['Completed orders',completed.length],['Completed value',money(totalValue)],['Average completed bill',completed.length?money(Math.round(totalValue/completed.length)):'₹0'],['Estimated item gross profit',profitOrders.length?money(estimatedGrossProfit):'Not available']].map(([label,value])=><div key={String(label)} style={{padding:14,border:'1px solid #e7e5e4',borderRadius:12}}><small style={{color:'#78716c'}}>{label}</small><b style={{display:'block',fontSize:20,marginTop:7}}>{value}</b></div>)}
   </div>
   <p style={{fontSize:10,color:'#78716c',marginTop:8}}>Cost coverage: {profitOrders.length} of {completed.length} completed bills have preparation-cost snapshots. Older bills and items without a saved preparation cost are excluded from this estimate.</p>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(250px,1fr))',gap:15,marginTop:16}}>
    <div style={{padding:14,border:'1px solid #e7e5e4',borderRadius:12}}><b style={{fontSize:13}}>Popular menu items</b>{topItems.map(([name,count])=><div key={name} style={{display:'flex',justifyContent:'space-between',gap:8,fontSize:11,padding:'9px 0',borderBottom:'1px solid #f1f5f9'}}><span>{name}</span><b>{count} sold</b></div>)}{!topItems.length&&<p style={{fontSize:11,color:'#78716c'}}>No order items yet.</p>}</div>
    <div style={{padding:14,border:'1px solid #e7e5e4',borderRadius:12}}><b style={{fontSize:13}}>Orders by hour</b><div style={{display:'flex',alignItems:'end',gap:3,height:120,marginTop:15}}>{hourCounts.map((n,h)=><div key={h} title={h+':00 · '+n+' orders'} style={{flex:1,minWidth:3,height:(n/maxHour*100)+'%',background:'#059669',borderRadius:'3px 3px 0 0',opacity:n?1:.16}}/>)}</div><div style={{display:'flex',justifyContent:'space-between',fontSize:9,color:'#78716c',marginTop:6}}><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>11 PM</span></div></div>
   </div>
  </div>}
  {tab==='command'&&<GlobalCommandCentre cafeId={cafeId}/>}
  {tab==='ai'&&<AICopilot cafeId={cafeId} cafeName={cafes.find(cafe=>cafe.id===cafeId)?.name||'your café'} branchId={branchId}/>}
  {tab==='insights'&&<BusinessInsights orders={orders} loyaltyCount={loyalty.length} staffCount={staff.length} branchName={branches.find(branch=>branch.id===branchId)?.name||'Selected branch'} />}
  {tab==='feedback'&&<div style={{marginTop:18}}>
   <div style={{display:'flex',justifyContent:'space-between',gap:10,alignItems:'center',flexWrap:'wrap'}}><div><h3 style={{margin:'0 0 5px',fontSize:17}}>Guest feedback</h3><p style={{fontSize:11,color:'#78716c',margin:0}}>Ratings submitted by guests after completed QR orders at this branch.</p></div><span style={{padding:'7px 10px',borderRadius:20,background:'#ecfdf5',color:'#047857',fontSize:11,fontWeight:800}}>{feedbackRows.length} reviews · {feedbackRows.length?(feedbackRows.reduce((sum,row)=>sum+row.rating,0)/feedbackRows.length).toFixed(1):'—'} / 5</span></div>
   <div style={{display:'grid',gap:9,marginTop:12}}>
    {feedbackRows.map(row=><article key={row.id} style={{border:'1px solid #e7e5e4',borderRadius:12,padding:13,background:'#fff'}}><div style={{display:'flex',justifyContent:'space-between',gap:9,flexWrap:'wrap'}}><b>Order #{row.orders?.order_number||row.order_id.slice(0,8)}</b><span aria-label={row.rating+' out of 5 stars'} style={{color:'#b45309',letterSpacing:2}}>{'★'.repeat(row.rating)}{'☆'.repeat(5-row.rating)}</span></div><p style={{fontSize:10,color:'#78716c',margin:'6px 0'}}>{new Date(row.created_at).toLocaleString()}</p>{row.comment&&<p style={{fontSize:12,color:'#44403c',margin:'5px 0',lineHeight:1.5}}>{row.comment}</p>}</article>)}
    {!feedbackRows.length&&<p style={{fontSize:12,color:'#78716c',padding:18,textAlign:'center',border:'1px dashed #d6d3d1',borderRadius:11}}>No guest feedback for this branch yet. Guests can leave a rating after their order is completed.</p>}
   </div>
  </div>}
  {tab==='loyalty'&&<div style={{marginTop:18}}>
   <h3 style={{margin:'0 0 5px',fontSize:17}}>Customer loyalty</h3><p style={{fontSize:11,color:'#78716c'}}>Customers earn 1 point per ₹10 on completed orders when a phone number is attached. Redeem points at the counter.</p>
   <label style={{display:'flex',gap:8,alignItems:'center',margin:'12px 0'}}><Search size={16}/><input value={loyaltySearch} onChange={e=>setLoyaltySearch(e.target.value)} placeholder="Search customer name or phone" style={{flex:1,padding:10,border:'1px solid #d6d3d1',borderRadius:8}}/></label>
   <div style={{display:'grid',gap:8}}>{filteredLoyalty.map(customer=><article key={customer.id} style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap',padding:12,border:'1px solid #e7e5e4',borderRadius:11}}>
    <div style={{flex:1,minWidth:150}}><b style={{fontSize:13}}>{customer.customer_name}</b><div style={{fontSize:10,color:'#78716c'}}>{customer.customer_phone} · {customer.total_orders} orders · {money(customer.total_spend_paise)} spend</div></div><b style={{color:'#047857'}}>{customer.points_balance} pts</b><button type="button" className="outline-btn" style={{width:'auto',padding:'7px 10px'}} onClick={()=>setRedeemAccount(customer.id)}>Redeem</button>
   </article>)}</div>
   {redeemAccount&&<form onSubmit={e=>{e.preventDefault();void redeem()}} style={{display:'flex',gap:8,flexWrap:'wrap',padding:13,background:'#f0fdf4',borderRadius:11,marginTop:12}}><input type="number" min="1" value={redeemPoints} onChange={e=>setRedeemPoints(e.target.value)} placeholder="Points to redeem" style={{flex:1,minWidth:120,padding:10,border:'1px solid #d6d3d1',borderRadius:8}}/><button className="btn" disabled={busy}>Confirm redemption</button><button type="button" className="outline-btn" style={{width:'auto'}} onClick={()=>setRedeemAccount('')}>Cancel</button></form>}
   {!filteredLoyalty.length&&<p style={{fontSize:12,color:'#78716c'}}>No loyalty customers yet. Customers are added after a completed order with a phone number.</p>}
  </div>}
  </>}
 </section>
}
