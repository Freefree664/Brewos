import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './lib/supabase'
import { QRCodeSVG } from 'qrcode.react'
import { Minus, Plus, Search, ShoppingBag, Sparkles, UtensilsCrossed, CheckCircle2, Clock3, PhoneCall, ArrowLeft } from 'lucide-react'

type MenuOption={id:string;name:string;extra_price_paise:number}
type MenuOptionGroup={id:string;name:string;required:boolean;min_select:number;max_select:number;options:MenuOption[]}
type MenuItem={id:string;name:string;description:string|null;category:string;price:number;image:string|null;available:boolean;option_groups?:MenuOptionGroup[]}
type PublicPromo={id:string;title:string;code:string;description:string;discount_type:'percentage'|'fixed';discount_value:number;min_order_paise:number;max_discount_paise:number|null;once_per_customer:boolean;ends_at:string|null}
type Props={token:string;items:MenuItem[];sessionActive:boolean;cafeSlug?:string;branchId?:string}
const rupees=(paise:number)=>'₹'+(paise/100).toLocaleString('en-IN',{maximumFractionDigits:2})
const progress=[{key:'pending',label:'Order placed',hint:'Your order has reached the café.'},{key:'accepted',label:'Confirmed',hint:'The café has confirmed your order.'},{key:'preparing',label:'Preparing',hint:'The kitchen is preparing your food.'},{key:'ready',label:'Ready',hint:'Your order is ready to be served.'},{key:'served',label:'Served',hint:'Your order has been served.'},{key:'completed',label:'Completed',hint:'Thank you for visiting us!'}]

async function payloadFingerprint(value: unknown): Promise<string> {
 const input=JSON.stringify(value)
 if(globalThis.crypto?.subtle){
  const digest=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(input))
  return Array.from(new Uint8Array(digest)).map(byte=>byte.toString(16).padStart(2,'0')).join('')
 }
 let hash=2166136261
 for(let index=0;index<input.length;index++){hash^=input.charCodeAt(index);hash=Math.imul(hash,16777619)}
 return (hash>>>0).toString(16).padStart(8,'0')
}
function createRequestUuid():string {
 if(globalThis.crypto?.randomUUID)return globalThis.crypto.randomUUID()
 if(globalThis.crypto?.getRandomValues){
  const bytes=new Uint8Array(16);globalThis.crypto.getRandomValues(bytes)
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128
  const hex=Array.from(bytes).map(byte=>byte.toString(16).padStart(2,'0')).join('')
  return hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20)
 }
 throw new Error('This browser cannot create a secure order retry ID. Please update your browser.')
}

export function CustomerOrdering({token,items,sessionActive,cafeSlug='',branchId=''}:Props){
 const [sessionPin,setSessionPin]=useState('')
 const [cart,setCart]=useState<Record<string,number>>({}),[notes,setNotes]=useState('')
 const [isOnline,setIsOnline]=useState(()=>typeof navigator==='undefined'?true:navigator.onLine)
 const restoredCartToken=useRef('')
 const pendingAttempt=useRef<{fingerprint:string;requestId:string}|null>(null)
 const skipCartPersistOnce=useRef(false)
 const [selectedOptionIds,setSelectedOptionIds]=useState<Record<string,string[]>>({})
 const [promotions,setPromotions]=useState<PublicPromo[]>([])
 const [promoCode,setPromoCode]=useState('')
 const [customerName,setCustomerName]=useState(''),[customerPhone,setCustomerPhone]=useState('')
 const [loyaltySummary,setLoyaltySummary]=useState<{earned:number;balance:number}|null>(null)
 const [feedbackRating,setFeedbackRating]=useState(5)
 const [feedbackComment,setFeedbackComment]=useState('')
 const [feedbackBusy,setFeedbackBusy]=useState(false)
 const [feedbackSubmitted,setFeedbackSubmitted]=useState(false)
 const [feedbackMessage,setFeedbackMessage]=useState('')
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[orderId,setOrderId]=useState(''),[orderNumber,setOrderNumber]=useState<number|null>(null),[orderStatus,setOrderStatus]=useState('pending')
 const [orderBill,setOrderBill]=useState<{subtotal_paise:number;discount_paise:number;tax_paise:number;total_paise:number;restaurant_name:string;upi_id:string|null;items:Array<{name:string;quantity:number;unit_price_paise:number;line_total_paise:number;customizations?:Array<{id?:string;name:string;extra_price_paise:number}>}>}|null>(null)
 const [paymentMode,setPaymentMode]=useState<'upi'|'cash'>('upi')
 const [callPanelOpen,setCallPanelOpen]=useState(false),[callBusy,setCallBusy]=useState(false),[callMessage,setCallMessage]=useState(''),[callSent,setCallSent]=useState(false)
 const [category,setCategory]=useState('All'),[search,setSearch]=useState('')
 const cartItems=useMemo(()=>items.filter(x=>(cart[x.id]||0)>0),[items,cart])
 const categories=useMemo(()=>['All',...Array.from(new Set(items.map(x=>x.category)))],[items])
 const visible=useMemo(()=>items.filter(x=>(category==='All'||x.category===category)&&(x.name+' '+(x.description||'')).toLowerCase().includes(search.toLowerCase().trim())),[items,category,search])
 const selectedOptionsFor=(item:MenuItem)=>item.option_groups?.flatMap(group=>group.options).filter(option=>(selectedOptionIds[item.id]||[]).includes(option.id))||[]
 const unitPriceFor=(item:MenuItem)=>item.price+selectedOptionsFor(item).reduce((sum,option)=>sum+option.extra_price_paise,0)
 const total=cartItems.reduce((sum,x)=>sum+unitPriceFor(x)*cart[x.id],0)
 const count=cartItems.reduce((sum,x)=>sum+cart[x.id],0)
 useEffect(()=>{
  const online=()=>setIsOnline(true),offline=()=>setIsOnline(false)
  window.addEventListener('online',online);window.addEventListener('offline',offline)
  return()=>{window.removeEventListener('online',online);window.removeEventListener('offline',offline)}
 },[])
 useEffect(()=>{
  if(!token||!items.length||restoredCartToken.current===token)return
  restoredCartToken.current=token
  skipCartPersistOnce.current=true
  setCart({});setSelectedOptionIds({});setNotes('');setPromoCode('')
  try{
   const raw=localStorage.getItem('rivantoq-cart-draft:'+token)
   if(!raw)return
   const saved=JSON.parse(raw) as {cart?:Record<string,number>;notes?:string;selectedOptionIds?:Record<string,string[]>;promoCode?:string}
   const knownItems=new Map(items.map(item=>[item.id,item]))
   const safeCart:Record<string,number>={}
   for(const [id,quantity] of Object.entries(saved.cart||{})){
    const item=knownItems.get(id)
    if(item?.available&&Number.isInteger(quantity)&&quantity>0)safeCart[id]=Math.min(20,quantity)
   }
   const safeOptions:Record<string,string[]>={}
   for(const [id,optionIds] of Object.entries(saved.selectedOptionIds||{})){
    const item=knownItems.get(id)
    if(!item)continue
    const allowed=new Set((item.option_groups||[]).flatMap(group=>group.options.map(option=>option.id)))
    safeOptions[id]=Array.isArray(optionIds)?optionIds.filter(optionId=>allowed.has(optionId)):[]
   }
   setCart(safeCart);setSelectedOptionIds(safeOptions)
   setNotes(typeof saved.notes==='string'?saved.notes.slice(0,500):'')
   setPromoCode(typeof saved.promoCode==='string'?saved.promoCode.slice(0,30):'')
  }catch{localStorage.removeItem('rivantoq-cart-draft:'+token)}
 },[token,items])
 useEffect(()=>{
  if(!token||restoredCartToken.current!==token||orderId)return
  if(skipCartPersistOnce.current){skipCartPersistOnce.current=false;return}
  try{
   if(!Object.keys(cart).length&&!notes&&!Object.keys(selectedOptionIds).length&&!promoCode){
    localStorage.removeItem('rivantoq-cart-draft:'+token);return
   }
   localStorage.setItem('rivantoq-cart-draft:'+token,JSON.stringify({cart,notes,selectedOptionIds,promoCode,savedAt:new Date().toISOString()}))
  }catch{/* Storage may be disabled or full; ordering remains available online. */}
 },[token,cart,notes,selectedOptionIds,promoCode,orderId])
 useEffect(()=>{
  let active=true
  async function loadPromotions(){
   if(!supabase||!cafeSlug||!branchId){setPromotions([]);return}
   const {data,error}=await supabase.rpc('get_public_cafe_promotions',{p_slug:cafeSlug,p_branch_id:branchId})
   if(!active)return
   if(error){setPromotions([]);return}
   setPromotions(Array.isArray(data)?data as unknown as PublicPromo[]:[])
  }
  void loadPromotions()
  return()=>{active=false}
 },[cafeSlug,branchId])
 function toggleOption(item:MenuItem,group:MenuOptionGroup,optionId:string,checked:boolean){
  const current=selectedOptionIds[item.id]||[]
  const chosenInGroup=current.filter(id=>group.options.some(option=>option.id===id))
  if(checked&&chosenInGroup.length>=group.max_select){setMessage('Choose up to '+group.max_select+' option(s) for '+group.name+'.');return}
  if(!checked&&chosenInGroup.length<=group.min_select){setMessage('Choose at least '+group.min_select+' option(s) for '+group.name+'.');return}
  setMessage('')
  setSelectedOptionIds(old=>{
   const latest=old[item.id]||[]
   return {...old,[item.id]:checked?[...latest,optionId]:latest.filter(id=>id!==optionId)}
  })
 }
 function optionsAreValid(item:MenuItem){
  return (item.option_groups||[]).every(group=>{
   const selected=(selectedOptionIds[item.id]||[]).filter(id=>group.options.some(option=>option.id===id)).length
   return selected>=group.min_select&&selected<=group.max_select
  })
 }
 function change(id:string,delta:number){
  const item=items.find(row=>row.id===id)
  if(delta>0&&item&&!optionsAreValid(item)){
   const missing=(item.option_groups||[]).find(group=>{
    const selected=(selectedOptionIds[item.id]||[]).filter(optionId=>group.options.some(option=>option.id===optionId)).length
    return selected<group.min_select
   })
   setMessage('Please choose at least '+(missing?.min_select||1)+' option(s) for '+(missing?.name||item.name)+'.')
   return
  }
  setCart(old=>{const next={...old},qty=(next[id]||0)+delta;if(qty<=0)delete next[id];else next[id]=Math.min(20,qty);return next})
 }
 useEffect(()=>{
  const client=supabase
  if(!orderId||!client)return
  let active=true
  const refresh=async()=>{
   const {data,error}=await client.rpc('get_guest_order_status',{p_token:token,p_order_id:orderId})
   if(!active||error||!data)return
   const result=data as {status?:string;order_number?:number;subtotal_paise?:number;discount_paise?:number;tax_paise?:number;total_paise?:number;restaurant_name?:string;upi_id?:string|null;loyalty_points_earned?:number;loyalty_points_balance?:number;items?:Array<{name:string;quantity:number;unit_price_paise:number;line_total_paise:number;customizations?:Array<{id?:string;name:string;extra_price_paise:number}>}>}
   if(result.status){setOrderStatus(result.status);if(result.status==='completed')setLoyaltySummary({earned:Number(result.loyalty_points_earned||0),balance:Number(result.loyalty_points_balance||0)})}
   if(typeof result.order_number==='number')setOrderNumber(result.order_number)
   if(typeof result.total_paise==='number')setOrderBill({subtotal_paise:result.subtotal_paise||0,discount_paise:result.discount_paise||0,tax_paise:result.tax_paise||0,total_paise:result.total_paise,restaurant_name:result.restaurant_name||'Restaurant',upi_id:result.upi_id||null,items:result.items||[]})
  }
  void refresh()
  const timer=window.setInterval(()=>void refresh(),7000)
  return()=>{active=false;window.clearInterval(timer)}
 },[orderId,token])
 async function placeOrder(){
  if(!supabase){setMessage('Ordering is temporarily unavailable. Please ask café staff for help.');return}
  if(!sessionActive){setMessage('This table is not open for ordering yet. Please wait for café staff to activate it.');return}
  if(!/^\d{6}$/.test(sessionPin)){setMessage('Enter the six-digit code provided by café staff.');return}
  if(!cartItems.length){setMessage('Please add at least one dish to your order.');return}
  const selectedPromo=promotions.find(promo=>promo.code===promoCode.trim().toUpperCase())
  if(selectedPromo?.once_per_customer&&!customerPhone.trim()){setMessage('Enter your mobile number to use this one-time promo code.');return}
  const invalidItem=cartItems.find(item=>!optionsAreValid(item))
  if(invalidItem){setMessage('Please finish the required options for '+invalidItem.name+' before placing your order.');return}
  setBusy(true);setMessage('')
  try{
   const requestDetails={token,pin:sessionPin,items:cartItems.map(x=>({menu_item_id:x.id,quantity:cart[x.id],option_ids:selectedOptionIds[x.id]||[]})),notes:notes.trim()||null,customerName:customerName.trim()||null,customerPhone:customerPhone.trim()||null,promoCode:promoCode.trim().toUpperCase()||null}
   const fingerprint=await payloadFingerprint(requestDetails)
   const storageKey='rivantoq-order-attempt:'+token
   let requestId=pendingAttempt.current?.fingerprint===fingerprint?pendingAttempt.current.requestId:''
   try{
    const saved=localStorage.getItem(storageKey)
    if(!requestId&&saved){
     const parsed=JSON.parse(saved) as {fingerprint?:string;requestId?:string}
     if(parsed.fingerprint===fingerprint&&typeof parsed.requestId==='string')requestId=parsed.requestId
    }
   }catch{/* In-memory retry protection remains available when storage is disabled. */}
   if(!requestId)requestId=createRequestUuid()
   pendingAttempt.current={fingerprint,requestId}
   try{localStorage.setItem(storageKey,JSON.stringify({fingerprint,requestId}))}catch{/* The in-memory key still protects retries on this page. */}
   const {data,error}=await supabase.rpc('submit_guest_order_customized_with_promo_idempotent',{p_request_id:requestId,p_token:token,p_pin:sessionPin,p_items:requestDetails.items,p_notes:requestDetails.notes,p_customer_name:requestDetails.customerName,p_customer_phone:requestDetails.customerPhone,p_promo_code:requestDetails.promoCode})
   if(error){setMessage(error.message||'We could not send your order. Please try again.');return}
   const result=data as {order_id?:string;error?:string;status?:string}|null
   if(result?.error){setMessage(result.error);return}
   if(!result?.order_id){setMessage('The café did not confirm this order. Please ask staff to check and try again.');return}
   setOrderId(result.order_id);setOrderStatus(result.status||'pending');setCart({});setSelectedOptionIds({});setNotes('');setPromoCode('');setLoyaltySummary(null)
   pendingAttempt.current=null
   try{localStorage.removeItem('rivantoq-cart-draft:'+token);localStorage.removeItem('rivantoq-order-attempt:'+token)}catch{/* Ignore unavailable local storage. */}
  }catch{setMessage('Connection problem. Please check your internet and try again.')}
  finally{setBusy(false)}
 }
 async function submitFeedback(){
  if(!supabase||!orderId||orderStatus!=='completed'||feedbackBusy||feedbackSubmitted)return
  setFeedbackBusy(true);setFeedbackMessage('')
  try{
   const {data,error}=await supabase.rpc('submit_order_feedback',{p_token:token,p_order_id:orderId,p_rating:feedbackRating,p_comment:feedbackComment.trim()||null})
   if(error){setFeedbackMessage(error.message||'Feedback could not be submitted. Please try again.');return}
   const result=data as {success?:boolean;error?:string}|null
   if(!result?.success){setFeedbackMessage(result?.error||'Feedback could not be submitted.');return}
   setFeedbackSubmitted(true);setFeedbackMessage('Thank you. Your feedback has been shared with the café team.')
  }catch{setFeedbackMessage('Connection problem. Please try again when you are online.')}
  finally{setFeedbackBusy(false)}
 }
 if(orderId){
  const currentIndex=progress.findIndex(x=>x.key===orderStatus)
  const cancelled=orderStatus==='cancelled'
  return <section className="guest-order-tracking" aria-live="polite">
   <div className="guest-success-icon"><CheckCircle2 size={28}/></div>
   <span className="guest-eyebrow">Rivantoq ORDER TRACKING</span>
   <h2>{cancelled?'Order cancelled':orderStatus==='completed'?'Your order is complete':'Your order is on its way!'}</h2>
   <p>Order {orderNumber?('#'+orderNumber):('#'+orderId.slice(0,8))} · Status updates automatically</p>
   {cancelled?<div className="guest-status-current">The café has cancelled this order. Please speak to the café team.</div>:<div className="guest-status-timeline">{progress.map((step,index)=><div className={'guest-status-step '+(index<currentIndex?'done':index===currentIndex?'current':'')} key={step.key}><span className="guest-status-dot">{index<currentIndex?<CheckCircle2 size={15}/>:index===currentIndex?<Clock3 size={15}/>:null}</span><div><b>{step.label}</b>{index===currentIndex&&<small>{step.hint}</small>}</div></div>)}</div>}
   {orderStatus==='completed'&&loyaltySummary&&customerPhone.trim()&&<div style={{marginTop:12,padding:13,borderRadius:12,background:'#ecfdf5',color:'#065f46',textAlign:'left'}}><b>Thanks for being a Rivantoq rewards member!</b><p style={{fontSize:12,margin:'5px 0 0'}}>You earned {loyaltySummary.earned} points. Your new balance is {loyaltySummary.balance} points.</p></div>}
    {orderStatus==='completed'&&<section style={{marginTop:16,padding:15,border:'1px solid #e7e5e4',borderRadius:14,background:'#fff',color:'#292524',textAlign:'left'}}>
     <b style={{fontSize:15}}>How was your visit?</b>
     <p style={{fontSize:11,color:'#78716c',margin:'5px 0 12px'}}>Your rating helps the café team improve its service.</p>
     {!feedbackSubmitted&&<><div role="group" aria-label="Rate your experience from one to five stars" style={{display:'flex',gap:7,marginBottom:12}}>{[1,2,3,4,5].map(value=><button key={value} type="button" aria-label={value+' star'+(value===1?'':'s')} aria-pressed={feedbackRating===value} onClick={()=>setFeedbackRating(value)} style={{border:'1px solid '+(feedbackRating===value?'#059669':'#e7e5e4'),borderRadius:9,padding:'8px 10px',background:feedbackRating===value?'#ecfdf5':'#fff',color:feedbackRating===value?'#047857':'#a8a29e',fontSize:18}}>★</button>)}</div>
     <label style={{display:'grid',gap:5,fontSize:11,color:'#57534e'}}>Comment (optional)<textarea value={feedbackComment} onChange={event=>setFeedbackComment(event.target.value.slice(0,1000))} maxLength={1000} rows={3} placeholder="Tell us what went well or what could be better" style={{width:'100%',padding:10,border:'1px solid #d6d3d1',borderRadius:9,resize:'vertical'}}/></label>
     <button type="button" className="guest-place-order" disabled={feedbackBusy} onClick={()=>void submitFeedback()} style={{marginTop:10}}>{feedbackBusy?'Sending feedback…':'Submit feedback'}</button></>}
     {feedbackMessage&&<p role="status" style={{fontSize:11,margin:'9px 0 0',padding:10,borderRadius:9,background:feedbackSubmitted?'#ecfdf5':'#f5f5f4',color:feedbackSubmitted?'#065f46':'#57534e'}}>{feedbackMessage}</p>}
    </section>}
    {orderStatus==='completed'&&orderBill&&<div style={{marginTop:18,padding:16,border:'1px solid #a7f3d0',borderRadius:14,background:'#fff',color:'#292524',textAlign:'left'}}><b style={{fontSize:16}}>Your digital bill</b><p style={{fontSize:12,color:'#78716c',margin:'4px 0 12px'}}>{orderBill.restaurant_name} · Bill #{orderNumber||orderId.slice(0,8)}</p><div style={{display:'grid',gap:7}}>{orderBill.items.map((item,index)=><div key={index} style={{display:'flex',justifyContent:'space-between',gap:10,fontSize:12}}><span>{item.name} × {item.quantity}{item.customizations?.length?<small style={{display:'block',color:'#78716c',marginTop:3}}>{item.customizations.map(option=>option.name).join(' · ')}</small>:null}</span><b>{rupees(item.line_total_paise)}</b></div>)}</div><div style={{borderTop:'1px solid #e7e5e4',marginTop:10,paddingTop:10,display:'grid',gap:5,fontSize:12}}><div style={{display:'flex',justifyContent:'space-between'}}><span>Subtotal</span><b>{rupees(orderBill.subtotal_paise)}</b></div>{orderBill.discount_paise>0&&<div style={{display:'flex',justifyContent:'space-between'}}><span>Discount</span><b>−{rupees(orderBill.discount_paise)}</b></div>}<div style={{display:'flex',justifyContent:'space-between',fontSize:15}}><b>Total to pay</b><b>{rupees(orderBill.total_paise)}</b></div></div><label style={{display:'grid',gap:5,fontSize:12,marginTop:13}}>Choose payment mode<select value={paymentMode} onChange={e=>setPaymentMode(e.target.value as 'upi'|'cash')} style={{padding:10,border:'1px solid #d6d3d1',borderRadius:8,background:'#fff'}}><option value="upi">UPI · Scan QR</option><option value="cash">Cash · Pay at counter</option></select></label>{paymentMode==='upi'&&orderBill.upi_id?<div style={{display:'grid',justifyItems:'center',gap:8,marginTop:12,padding:12,background:'#f0fdf4',borderRadius:12}}><b>Scan to pay {rupees(orderBill.total_paise)}</b><QRCodeSVG value={'upi://pay?pa='+encodeURIComponent(orderBill.upi_id)+'&pn='+encodeURIComponent(orderBill.restaurant_name)+'&am='+(orderBill.total_paise/100).toFixed(2)+'&cu=INR&tn='+encodeURIComponent('Order '+(orderNumber||''))} size={190}/><small>UPI ID: {orderBill.upi_id}</small></div>:paymentMode==='upi'?<p style={{fontSize:12,color:'#b45309',marginTop:10}}>This restaurant has not added its UPI ID yet. Please pay at the counter.</p>:<p style={{fontSize:12,color:'#57534e',marginTop:10}}>Please pay cash at the counter. The restaurant team will confirm your payment.</p>}<p style={{fontSize:10,color:'#78716c',marginBottom:0}}>Keep this bill for your records. Your payment is not confirmed until the restaurant verifies it.</p></div>}
   <p className="guest-tracking-footnote">Keep this page open to see the latest updates. It refreshes automatically.</p>
  </section>
 }
 if(callPanelOpen&&!orderId){
  return <section style={{maxWidth:620,margin:'0 auto',padding:'24px 16px',color:'#292524'}}>
   <button type="button" className="outline-btn" style={{width:'auto',marginBottom:20}} onClick={()=>{setCallPanelOpen(false);setCallMessage('')}}><ArrowLeft size={15}/> Back to menu</button>
   <div style={{background:'#fff',border:'1px solid #e7e5e4',borderRadius:18,padding:22,textAlign:'center'}}>
    <div style={{width:58,height:58,borderRadius:18,background:'#ecfdf5',color:'#047857',display:'grid',placeItems:'center',margin:'0 auto 14px'}}><PhoneCall size={27}/></div>
    <span className="guest-eyebrow">RIVANTOQ GUEST SERVICE</span>
    <h2 style={{margin:'8px 0',fontSize:24}}>Call a waiter</h2>
    <p style={{fontSize:13,color:'#78716c',lineHeight:1.6}}>Need help, a menu question, or assistance at your table? Send a request and a waiter will be notified.</p>
    {!sessionActive?<p role="status" style={{padding:12,borderRadius:10,background:'#fffbeb',color:'#92400e',fontSize:12}}>This table is not active yet. Please ask café staff to open your table.</p>:<>
     <button type="button" className="guest-place-order" disabled={callBusy||callSent||!supabase||!sessionActive} onClick={async()=>{
      if(!supabase)return;
      setCallBusy(true);setCallMessage('');
      try{
       const {data,error}=await supabase.rpc('call_waiter_for_table',{p_token:token});
       if(error){setCallMessage(error.message||'Could not send your request. Please ask café staff.');return;}
       const result=data as {request_id?:string;status?:string;error?:string;already_requested?:boolean}|null;
       if(result?.error){setCallMessage(result.error);return;}
       if(!result?.request_id){setCallMessage('The café did not confirm your request. Please try again or ask staff.');return;}
       setCallSent(true);setCallMessage(result.already_requested?'A waiter has already been called for this table.':'Your request has been sent. A waiter has been notified.');
      }catch{setCallMessage('Connection problem. Please check your internet and try again.');}
      finally{setCallBusy(false);}
     }}>{callBusy?'Sending request…':callSent?'Waiter requested':'Call waiter now'}</button>
    </>}
    {callMessage&&<p role="status" style={{marginTop:12,padding:11,borderRadius:9,background:callSent?'#ecfdf5':'#f5f5f4',color:callSent?'#065f46':'#57534e',fontSize:12}}>{callMessage}</p>}
    {callSent&&<p style={{fontSize:11,color:'#78716c'}}>Please keep this page open. The waiter will come to your table.</p>}
   </div>
  </section>
 }
 return <section className="guest-ordering">
  {promotions.length>0&&<section style={{display:'grid',gap:8,padding:13,marginBottom:14,borderRadius:13,border:'1px solid #a7f3d0',background:'linear-gradient(120deg,#ecfdf5,#fff)'}}>
   <b style={{fontSize:12,color:'#065f46'}}>Offers at this café</b>
   <div style={{display:'grid',gap:7}}>{promotions.map(promo=><div key={promo.id} style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center',flexWrap:'wrap',fontSize:11}}>
    <span><b>{promo.title}</b> · {promo.discount_type==='percentage'?promo.discount_value+'% off':rupees(promo.discount_value)+' off'}{promo.min_order_paise>0?' on orders from '+rupees(promo.min_order_paise):''}</span>
    <button type="button" className="outline-btn" style={{width:'auto',padding:'6px 9px'}} onClick={()=>{setPromoCode(promo.code);setMessage('Promo code '+promo.code+' added. Apply it at checkout.')}}>{promo.code} · Use</button>
   </div>)}</div>
  </section>}
  <div className="guest-menu-heading"><div><span className="guest-eyebrow"><Sparkles size={13}/> FRESH FROM OUR KITCHEN</span><h2>Explore the menu</h2><p>Find your favourites and build your order.</p><button type="button" className="outline-btn" style={{width:'auto',marginTop:10}} onClick={()=>{setCallPanelOpen(true);setCallMessage('');setCallSent(false)}}><PhoneCall size={15}/> Call waiter</button></div><div className="guest-cart-count"><ShoppingBag size={16}/><b>{count}</b><span>in cart</span></div></div>
  {!sessionActive&&<div className="guest-session-closed" role="status"><Clock3 size={18}/><div><b>This table is not open yet</b><span>Your café team must activate this table before you can order.</span></div></div>}
  {sessionActive&&<div className="guest-session-code"><span>TABLE SESSION ACTIVE</span><b>Ready for ordering</b><small>Ask café staff for the six-digit code.</small></div>}
  <label className="guest-search"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search dishes or ingredients…"/></label>
  <div className="guest-categories">{categories.map(x=><button type="button" key={x} className={category===x?'active':''} onClick={()=>setCategory(x)}>{x}</button>)}</div>
  {!visible.length&&<div className="guest-no-items"><UtensilsCrossed size={24}/><b>No dishes found</b><span>Try another category or search.</span></div>}
  <div className="guest-menu-grid">{visible.map(item=><article className="guest-dish-card" key={item.id}>
   <div className="guest-dish-image">{item.image?<img src={item.image} alt={item.name}/>:<div className="guest-image-placeholder"><UtensilsCrossed size={26}/><span>Made with care</span></div>}<span className="guest-dish-category">{item.category}</span></div>
   <div className="guest-dish-info"><h3>{item.name}</h3>{item.description&&<p>{item.description}</p>}
    {(item.option_groups||[]).length>0&&<div style={{display:'grid',gap:9,margin:'10px 0',padding:10,borderRadius:10,background:'#fafaf9'}}>
     {(item.option_groups||[]).map(group=><fieldset key={group.id} style={{border:0,padding:0,margin:0,minWidth:0}}>
      <legend style={{fontSize:11,fontWeight:800,color:'#44403c'}}>{group.name} <span style={{fontWeight:500,color:'#78716c'}}>· {group.min_select>0?'Choose at least '+group.min_select:'Optional'} · up to {group.max_select}</span></legend>
      <div style={{display:'grid',gap:5,marginTop:5}}>
       {group.options.map(option=><label key={option.id} style={{display:'flex',alignItems:'center',gap:7,fontSize:11,color:'#57534e'}}>
        <input type="checkbox" checked={(selectedOptionIds[item.id]||[]).includes(option.id)} onChange={event=>toggleOption(item,group,option.id,event.target.checked)} />
        <span style={{flex:1}}>{option.name}</span><b>{option.extra_price_paise>0?'+'+rupees(option.extra_price_paise):'Included'}</b>
       </label>)}
      </div>
     </fieldset>)}
    </div>}
    <div className="guest-dish-bottom"><strong>{rupees(unitPriceFor(item))}</strong><div className="guest-qty-control"><button type="button" aria-label={'Remove one '+item.name} disabled={!cart[item.id]} onClick={()=>change(item.id,-1)}><Minus size={14}/></button><b>{cart[item.id]||0}</b><button type="button" aria-label={'Add one '+item.name} disabled={(cart[item.id]||0)>=20||!sessionActive} onClick={()=>change(item.id,1)}><Plus size={14}/></button></div></div></div>
  </article>)}</div>
  {cartItems.length>0&&<div className="guest-checkout">
   <div className="guest-checkout-head"><div><span>YOUR SELECTION</span><h3>Your order</h3></div><b>{count} items</b></div>
   {cartItems.map(x=><div className="guest-cart-row" key={x.id}><span>{x.name} × {cart[x.id]}{selectedOptionsFor(x).length>0&&<small style={{display:'block',color:'#78716c',marginTop:3}}>{selectedOptionsFor(x).map(option=>option.name).join(' · ')}</small>}</span><b>{rupees(unitPriceFor(x)*cart[x.id])}</b></div>)}
   <div className="guest-total"><span>Subtotal</span><strong>{rupees(total)}</strong></div>
   <label className="guest-field">Promo code <span>Optional · discounts are verified at checkout</span><input value={promoCode} onChange={e=>setPromoCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g,'').slice(0,30))} maxLength={30} placeholder="Enter promo code"/></label>
   <label className="guest-field">Your name <span>Optional</span><input value={customerName} onChange={e=>setCustomerName(e.target.value.slice(0,100))} maxLength={100} placeholder="Name for your order"/></label>
    <label className="guest-field">Mobile number <span>{promotions.find(promo=>promo.code===promoCode.trim().toUpperCase())?.once_per_customer?'Required for this one-use promo code':'Optional · Add it to earn reward points'}</span><input type="tel" value={customerPhone} onChange={e=>setCustomerPhone(e.target.value.slice(0,20))} maxLength={20} placeholder="e.g. +91 98765 43210"/></label>
    <label className="guest-field">Special instructions <span>Optional</span><textarea value={notes} onChange={e=>setNotes(e.target.value.slice(0,500))} placeholder="Allergies or preparation preferences?"/></label>
   <label className="guest-field">Six-digit code from café staff<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={sessionPin} onChange={e=>setSessionPin(e.target.value.replace(/\D/g,'').slice(0,6))} placeholder="Enter table code" /></label>
   <button type="button" className="guest-place-order" onClick={()=>void placeOrder()} disabled={busy||!isOnline||!cartItems.length||!sessionActive||!/^\d{6}$/.test(sessionPin)||!supabase}>{busy?'Sending your order…':!isOnline?'Reconnect to place order':'Place order · '+rupees(total)}</button>
   <p className="guest-payment-note">No payment is collected here. Your server will help with payment.</p>
   <p role="status" className="guest-payment-note">{isOnline?"Your cart draft is saved on this device.":"You are offline. Your cart is saved on this device; reconnect before sending the order."}</p>
  </div>}
  {message&&<p role="status" className="guest-message">{message}</p>}
 </section>
}

export function TablePinIssuer({tableId}:{tableId:string}){
 const [active,setActive]=useState(false),[pin,setPin]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 useEffect(()=>{
  let alive=true
  async function load(){if(!supabase)return;const {data,error}=await supabase.rpc('get_table_session_status',{p_table_id:tableId});if(!alive)return;if(error){setMessage(error.message);return}const result=data as {active?:boolean;pin?:string|null}|null;setActive(Boolean(result?.active));setPin(result?.pin||'')}
  void load()
  return()=>{alive=false}
 },[tableId])
 async function toggleSession(){
  if(!supabase)return
  setBusy(true);setMessage('')
  const {data,error}=await supabase.rpc(active?'end_table_session':'start_table_session',{p_table_id:tableId})
  setBusy(false)
  if(error){setMessage(error.message);return}
  if(active){setActive(false);setPin('');setMessage('Table session ended. The customer code is now invalid.')}
  else{const result=data as {pin?:string}|null;setActive(true);setPin(result?.pin||'');setMessage('Table activated. Share the six-digit code with the customer.')}
 }
 return <div style={{marginTop:10,padding:12,borderRadius:10,background:active?'#ecfdf5':'#f5f5f4',border:'1px solid '+(active?'#a7f3d0':'#e7e5e4')}}>
  <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center',flexWrap:'wrap'}}><b>{active?'Ordering session active':'Ordering session closed'}</b><button type="button" onClick={()=>void toggleSession()} disabled={busy} style={{padding:'8px 11px',border:0,borderRadius:8,background:active?'#fee2e2':'#047857',color:active?'#991b1b':'#fff',fontSize:12,fontWeight:700}}>{busy?'Please wait…':active?'End table session':'Activate table & show code'}</button></div>
  {active&&pin&&<div style={{marginTop:10}}><small style={{display:'block',color:'#047857',fontWeight:700}}>CUSTOMER ACTIVATION CODE</small><b style={{fontSize:25,letterSpacing:5,color:'#065f46'}}>{pin}</b><p style={{fontSize:11,margin:'4px 0 0',color:'#475569'}}>Share this code with the customer. It stays valid until you end the session.</p></div>}
  {message&&<p role="status" style={{fontSize:11,margin:'8px 0 0',color:'#475569'}}>{message}</p>}
 </div>
}
