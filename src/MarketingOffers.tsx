import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CalendarClock, Copy, Plus, RefreshCw, Tag, ToggleLeft } from 'lucide-react'
import { supabase } from './lib/supabase'

type Branch={id:string;name:string}
type Promotion={
 id:string;cafe_id:string;branch_id:string|null;title:string;code:string;description:string;
 discount_type:'percentage'|'fixed';discount_value:number;min_order_paise:number;max_discount_paise:number|null;
 max_redemptions:number|null;redemption_count:number;once_per_customer:boolean;starts_at:string;ends_at:string|null;
 active:boolean;created_at:string
}
const field:React.CSSProperties={width:'100%',padding:11,border:'1px solid #d6d3d1',borderRadius:9,background:'#fff',color:'#292524',font:'inherit'}
const label:React.CSSProperties={display:'grid',gap:5,fontSize:11,color:'#57534e',fontWeight:700}
const money=(paise:number)=>'₹'+(paise/100).toLocaleString('en-IN',{maximumFractionDigits:2})
const dateTimeLocal=(date:Date)=>{
 const p=(n:number)=>String(n).padStart(2,'0')
 return date.getFullYear()+'-'+p(date.getMonth()+1)+'-'+p(date.getDate())+'T'+p(date.getHours())+':'+p(date.getMinutes())
}
export default function MarketingOffers({cafeId,branchId,branches}:{cafeId:string;branchId:string;branches:Branch[]}){
 const [rows,setRows]=useState<Promotion[]>([])
 const [loading,setLoading]=useState(false)
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 const [title,setTitle]=useState('')
 const [code,setCode]=useState('')
 const [description,setDescription]=useState('')
 const [discountType,setDiscountType]=useState<'percentage'|'fixed'>('percentage')
 const [discountValue,setDiscountValue]=useState('10')
 const [minOrder,setMinOrder]=useState('0')
 const [maxDiscount,setMaxDiscount]=useState('')
 const [maxRedemptions,setMaxRedemptions]=useState('')
 const [oncePerCustomer,setOncePerCustomer]=useState(true)
 const [allBranches,setAllBranches]=useState(false)
 const [startsAt,setStartsAt]=useState(()=>dateTimeLocal(new Date()))
 const [endsAt,setEndsAt]=useState('')

 const refresh=useCallback(async()=>{
  if(!supabase||!cafeId){setRows([]);return}
  setLoading(true)
  let query=supabase.from('cafe_promotions').select('id,cafe_id,branch_id,title,code,description,discount_type,discount_value,min_order_paise,max_discount_paise,max_redemptions,redemption_count,once_per_customer,starts_at,ends_at,active,created_at').eq('cafe_id',cafeId).order('created_at',{ascending:false}).limit(100)
  if(branchId)query=query.or('branch_id.is.null,branch_id.eq.'+branchId)
  const {data,error}=await query
  setLoading(false)
  if(error){setMessage(error.message);return}
  setRows((data||[]) as Promotion[])
 },[cafeId,branchId])
 useEffect(()=>{void refresh()},[refresh])

 async function createPromotion(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(!supabase||!cafeId||!branchId)return
  const normalized=code.trim().toUpperCase()
  const rawValue=Number(discountValue)
  const valuePaise=discountType==='fixed'?Math.round(rawValue*100):Math.round(rawValue)
  const minimumPaise=Math.round(Number(minOrder||0)*100)
  const capPaise=maxDiscount.trim()===''?null:Math.round(Number(maxDiscount)*100)
  const redemptionCap=maxRedemptions.trim()===''?null:Number(maxRedemptions)
  const start=new Date(startsAt)
  const end=endsAt?new Date(endsAt):null
  if(!/^[A-Z0-9_-]{3,30}$/.test(normalized)){setMessage('Use 3–30 letters, numbers, hyphens or underscores for the code.');return}
  if(!title.trim()||!Number.isFinite(valuePaise)||valuePaise<1||(discountType==='percentage'&&valuePaise>90)||(discountType==='fixed'&&valuePaise>10000000)){
   setMessage(discountType==='percentage'?'Enter a percentage from 1 to 90.':'Enter a fixed discount between ₹0.01 and ₹1,00,000.');return
  }
  if(!Number.isFinite(minimumPaise)||minimumPaise<0|| (capPaise!==null&&(!Number.isFinite(capPaise)||capPaise<0))){setMessage('Check the minimum order and maximum discount values.');return}
  if(redemptionCap!==null&&(!Number.isInteger(redemptionCap)||redemptionCap<1)){setMessage('Maximum redemptions must be a positive whole number.');return}
  if(Number.isNaN(start.getTime())||(end&&Number.isNaN(end.getTime()))||(end&&end<=start)){setMessage('The promotion end time must be later than its start time.');return}
  setBusy(true);setMessage('')
  const {error}=await supabase.from('cafe_promotions').insert({
   cafe_id:cafeId,branch_id:allBranches?null:branchId,title:title.trim(),code:normalized,
   description:description.trim(),discount_type:discountType,discount_value:valuePaise,
   min_order_paise:minimumPaise,max_discount_paise:capPaise,max_redemptions:redemptionCap,
   once_per_customer:oncePerCustomer,starts_at:start.toISOString(),ends_at:end?.toISOString()||null,
   active:true,updated_at:new Date().toISOString()
  })
  setBusy(false)
  if(error){setMessage(error.code==='23505'?'This promo code already exists for this café.':error.message);return}
  setTitle('');setCode('');setDescription('');setDiscountValue('10');setMinOrder('0')
  setMaxDiscount('');setMaxRedemptions('');setEndsAt('')
  setMessage('Promotion created. Guests can use it at QR checkout when it is active.')
  await refresh()
 }
 async function toggleActive(row:Promotion){
  if(!supabase)return
  setBusy(true);setMessage('')
  const {error}=await supabase.from('cafe_promotions').update({active:!row.active,updated_at:new Date().toISOString()}).eq('id',row.id).eq('cafe_id',cafeId)
  setBusy(false)
  if(error){setMessage(error.message);return}
  await refresh()
 }
 async function copyCode(value:string){
  try{await navigator.clipboard.writeText(value);setMessage('Promo code copied.')}
  catch{setMessage('Promo code: '+value)}
 }
 function discountLabel(row:Promotion){return row.discount_type==='percentage'?row.discount_value+'% off':money(row.discount_value)+' off'}
 function stateLabel(row:Promotion){
  if(!row.active)return 'Paused'
  if(row.ends_at&&new Date(row.ends_at)<=new Date())return 'Expired'
  if(new Date(row.starts_at)>new Date())return 'Scheduled'
  if(row.max_redemptions!==null&&row.redemption_count>=row.max_redemptions)return 'Limit reached'
  return 'Active'
 }
 return <div style={{display:'grid',gap:13,marginTop:18}}>
  <section style={{border:'1px solid #e7e5e4',borderRadius:15,padding:15,background:'linear-gradient(130deg,#ecfdf5,#fff 66%,#fffbeb)'}}>
   <div style={{display:'flex',alignItems:'center',gap:8,color:'#047857',fontSize:10,fontWeight:900,letterSpacing:1.2}}><Tag size={15}/> RIVANTOQ MARKETING</div>
   <h3 style={{fontSize:18,margin:'6px 0'}}>Offers & promo codes</h3>
   <p style={{fontSize:11,color:'#78716c',lineHeight:1.6,margin:0}}>Create discounts for this café or a single branch. Discount values, expiry, redemption limits and customer reuse checks are verified by the database when an order is placed.</p>
  </section>
  <form onSubmit={createPromotion} style={{display:'grid',gap:10,border:'1px solid #e7e5e4',borderRadius:14,padding:14,background:'#fff'}}>
   <b style={{fontSize:14}}>Create an offer</b>
   <label style={label}>Offer title<input required maxLength={100} value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Weekend special" style={field}/></label>
   <label style={label}>Promo code<input required maxLength={30} value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g,''))} placeholder="WEEKEND10" style={{...field,textTransform:'uppercase',letterSpacing:1}}/><small style={{fontWeight:400,color:'#78716c'}}>3–30 characters · A–Z, 0–9, underscore or hyphen.</small></label>
   <label style={label}>Description (optional)<input maxLength={300} value={description} onChange={e=>setDescription(e.target.value)} placeholder="A short message guests will see" style={field}/></label>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(140px,1fr))',gap:9}}>
    <label style={label}>Discount type<select value={discountType} onChange={e=>setDiscountType(e.target.value as 'percentage'|'fixed')} style={field}><option value="percentage">Percentage</option><option value="fixed">Fixed amount (₹)</option></select></label>
    <label style={label}>{discountType==='percentage'?'Discount (%)':'Discount (₹)'}<input required type="number" min={discountType==='percentage'?1:0.01} max={discountType==='percentage'?90:100000} step={discountType==='percentage'?1:0.01} value={discountValue} onChange={e=>setDiscountValue(e.target.value)} style={field}/></label>
   </div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(140px,1fr))',gap:9}}>
    <label style={label}>Minimum order (₹)<input type="number" min="0" step="0.01" value={minOrder} onChange={e=>setMinOrder(e.target.value)} style={field}/></label>
    <label style={label}>Maximum discount (₹)<input type="number" min="0" step="0.01" value={maxDiscount} onChange={e=>setMaxDiscount(e.target.value)} placeholder="No cap" style={field}/></label>
   </div>
   <label style={label}>Maximum total redemptions (optional)<input type="number" min="1" step="1" value={maxRedemptions} onChange={e=>setMaxRedemptions(e.target.value)} placeholder="Unlimited" style={field}/></label>
   <label style={{display:'flex',alignItems:'center',gap:8,fontSize:11,color:'#57534e'}}><input type="checkbox" checked={oncePerCustomer} onChange={e=>setOncePerCustomer(e.target.checked)}/> Limit to one redemption per mobile number</label>
   <label style={{display:'flex',alignItems:'center',gap:8,fontSize:11,color:'#57534e'}}><input type="checkbox" checked={allBranches} onChange={e=>setAllBranches(e.target.checked)}/> Make this offer available at all branches</label>
   <label style={label}>Starts at<input required type="datetime-local" value={startsAt} onChange={e=>setStartsAt(e.target.value)} style={field}/></label>
   <label style={label}>Ends at (optional)<input type="datetime-local" min={startsAt} value={endsAt} onChange={e=>setEndsAt(e.target.value)} style={field}/></label>
   <button className="btn" disabled={busy||!branchId} style={{justifyContent:'center'}}><Plus size={15}/> {busy?'Creating…':'Create promotion'}</button>
  </form>
  <section style={{display:'grid',gap:9}}>
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,flexWrap:'wrap'}}><h3 style={{fontSize:15,margin:0}}>Your offers · {rows.length}</h3><button type="button" className="outline-btn" style={{width:'auto'}} disabled={loading} onClick={()=>void refresh()}><RefreshCw size={14}/> Refresh</button></div>
   {message&&<p role="status" style={{padding:10,borderRadius:9,background:'#f0fdf4',color:'#166534',fontSize:12,overflowWrap:'anywhere'}}>{message}</p>}
   {loading&&<p role="status" style={{fontSize:12,color:'#78716c'}}>Loading offers…</p>}
   {rows.map(row=><article key={row.id} style={{border:'1px solid #e7e5e4',borderRadius:12,padding:13,background:'#fff',display:'grid',gap:8}}>
    <div style={{display:'flex',justifyContent:'space-between',gap:9,alignItems:'center',flexWrap:'wrap'}}>
     <div><b style={{fontSize:14}}>{row.title}</b><small style={{display:'block',color:'#78716c',fontSize:10,marginTop:3}}>{row.branch_id?(branches.find(branch=>branch.id===row.branch_id)?.name||'Selected branch'):'All branches'} · {stateLabel(row)}</small></div>
     <b style={{color:'#047857',fontSize:16}}>{discountLabel(row)}</b>
    </div>
    <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>
     <code style={{padding:'7px 10px',borderRadius:8,background:'#f5f5f4',fontWeight:900,letterSpacing:1}}>{row.code}</code>
     <button type="button" className="outline-btn" style={{width:'auto',padding:'6px 9px'}} onClick={()=>void copyCode(row.code)}><Copy size={13}/> Copy</button>
     <button type="button" className="outline-btn" style={{width:'auto',padding:'6px 9px'}} disabled={busy} onClick={()=>void toggleActive(row)}><ToggleLeft size={13}/>{row.active?'Pause':'Activate'}</button>
    </div>
    <div style={{fontSize:10,color:'#78716c',display:'flex',gap:10,flexWrap:'wrap'}}>
     <span>{row.redemption_count}{row.max_redemptions===null?' redemptions':' / '+row.max_redemptions+' used'}</span>
     {row.min_order_paise>0&&<span>Min. order {money(row.min_order_paise)}</span>}
     {row.max_discount_paise!==null&&<span>Max discount {money(row.max_discount_paise)}</span>}
     {row.once_per_customer&&<span>One per mobile number</span>}
    </div>
    {row.description&&<p style={{fontSize:11,color:'#57534e',margin:0}}>{row.description}</p>}
    <p style={{fontSize:10,color:'#78716c',margin:0,display:'flex',alignItems:'center',gap:5}}><CalendarClock size={13}/> {new Date(row.starts_at).toLocaleString()} {row.ends_at?'– '+new Date(row.ends_at).toLocaleString():'· No expiry'}</p>
   </article>)}
   {!loading&&!rows.length&&<p style={{padding:18,textAlign:'center',border:'1px dashed #d6d3d1',borderRadius:11,fontSize:12,color:'#78716c'}}>No promotions yet. Create your first offer above.</p>}
  </section>
 </div>
}
