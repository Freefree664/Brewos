import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, MapPin, Search, UtensilsCrossed, Coffee, ArrowUpRight } from 'lucide-react'
import { supabase } from './lib/supabase'

type BranchInfo = { id:string; name:string; address:string|null }
type CafeInfo = { cafe_name:string; branches:BranchInfo[] }
type PublicPromo={id:string;title:string;code:string;description:string;discount_type:'percentage'|'fixed';discount_value:number;min_order_paise:number;max_discount_paise:number|null;once_per_customer:boolean;ends_at:string|null}
type PublicItem = { id:string; name:string; description:string|null; image_url:string|null; price_paise:number; option_groups?:Array<{id:string;name:string;options:Array<{id:string;name:string;extra_price_paise:number}>}> }
type PublicCategory = { id:string; name:string; items:PublicItem[] }
type PublicMenu = { id:string; name:string; description:string|null; logo_url:string|null; tagline:string|null; brand_color:string; website_url:string|null; instagram_url:string|null; facebook_url:string|null; contact_email:string|null; contact_phone:string|null; branch:{id:string;name:string;address:string|null;phone:string|null}; categories:PublicCategory[] }

const money=(paise:number)=>'₹'+(paise/100).toLocaleString('en-IN',{maximumFractionDigits:2})
const pageCard:React.CSSProperties={border:'1px solid #e7e5e4',borderRadius:18,background:'#fff',boxShadow:'0 16px 46px rgba(41,37,36,.07)'}

export default function PublicCafePage({slug}:{slug:string}){
 const [info,setInfo]=useState<CafeInfo|null>(null)
 const [branchId,setBranchId]=useState('')
 const [menu,setMenu]=useState<PublicMenu|null>(null)
 const [promotions,setPromotions]=useState<PublicPromo[]>([])
 const [loading,setLoading]=useState(true)
 const [menuLoading,setMenuLoading]=useState(false)
 const [message,setMessage]=useState('')
 const [search,setSearch]=useState('')
 const [category,setCategory]=useState('All')

 useEffect(()=>{
  let alive=true
  async function load(){
   if(!supabase){setLoading(false);setMessage('This restaurant page is temporarily unavailable.');return}
   const {data,error}=await supabase.rpc('get_public_reservation_info',{p_slug:slug})
   if(!alive)return
   setLoading(false)
   if(error||!data){setMessage('This restaurant page could not be found.');return}
   const result=data as CafeInfo
   const branches=Array.isArray(result.branches)?result.branches:[]
   setInfo({cafe_name:String(result.cafe_name||'Rivantoq restaurant'),branches})
   const branchHint=new URLSearchParams(window.location.search).get('branch')||''
   setBranchId(branches.some(branch=>branch.id===branchHint)?branchHint:(branches[0]?.id||''))
  }
  void load()
  return()=>{alive=false}
 },[slug])

 useEffect(()=>{
  let alive=true
  async function loadMenu(){
   if(!supabase||!branchId){setMenu(null);setPromotions([]);return}
   setMenuLoading(true);setMessage('')
   const {data,error}=await supabase.rpc('get_public_cafe_menu',{p_slug:slug,p_branch_id:branchId})
   if(!alive)return
   setMenuLoading(false)
   if(error||!data){setMenu(null);setMessage('The menu is not available for this branch yet.');return}
   const value=data as PublicMenu
   setMenu({
    id:String(value.id||''),name:String(value.name||info?.cafe_name||'Restaurant'),
    description:value.description==null?null:String(value.description),
    logo_url:value.logo_url==null?null:String(value.logo_url),
    tagline:value.tagline==null?null:String(value.tagline),
    brand_color:typeof value.brand_color==='string'&&/^#[0-9A-Fa-f]{6}$/.test(value.brand_color)?value.brand_color:'#047857',
    website_url:value.website_url==null?null:String(value.website_url),
    instagram_url:value.instagram_url==null?null:String(value.instagram_url),
    facebook_url:value.facebook_url==null?null:String(value.facebook_url),
    contact_email:value.contact_email==null?null:String(value.contact_email),
    contact_phone:value.contact_phone==null?null:String(value.contact_phone),
    branch:value.branch,
    categories:Array.isArray(value.categories)?value.categories:[]
   })
   const promoResult=await supabase.rpc('get_public_cafe_promotions',{p_slug:slug,p_branch_id:branchId})
   if(!alive)return
   setPromotions(!promoResult.error&&Array.isArray(promoResult.data)?promoResult.data as unknown as PublicPromo[]:[])
  }
  void loadMenu()
  return()=>{alive=false}
 },[slug,branchId])

 const categories=useMemo(()=>['All',...(menu?.categories||[]).map(row=>row.name)],[menu])
 const visibleItems=useMemo(()=>{
  const rows=(menu?.categories||[]).filter(row=>category==='All'||row.name===category)
  const term=search.trim().toLowerCase()
  return rows.flatMap(row=>row.items.map(item=>({...item,category_name:row.name})))
   .filter(item=>!term||(item.name+' '+(item.description||'')+' '+item.category_name).toLowerCase().includes(term))
 },[menu,category,search])
 const bookingUrl=window.location.origin+import.meta.env.BASE_URL+'?reserve='+encodeURIComponent(slug)+'&branch='+encodeURIComponent(branchId)

 return <main className="public-cafe-3d" style={{minHeight:'100vh',background:'linear-gradient(155deg,#f4ead8,#f0fdf4 55%,#fff)',padding:'24px 14px 50px',color:'#292524'}}>
  <div style={{maxWidth:1050,margin:'0 auto'}}>
   <header style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap',marginBottom:18}}>
    <div style={{display:'flex',alignItems:'center',gap:10}}>
     <span style={{width:42,height:42,display:'grid',placeItems:'center',borderRadius:14,background:'#047857',color:'#fff',fontWeight:900,fontSize:20}}>R</span>
     <div><b style={{fontSize:18}}>Rivantoq</b><small style={{display:'block',fontSize:10,color:'#78716c',letterSpacing:1.2}}>RESTAURANT MINI-SITE</small></div>
    </div>
    {info&&branchId&&<a href={bookingUrl} style={{display:'inline-flex',alignItems:'center',gap:7,padding:'10px 14px',background:'#047857',color:'#fff',textDecoration:'none',borderRadius:10,fontSize:12,fontWeight:800}}><CalendarDays size={15}/> Request a table</a>}
   </header>
   <section style={{...pageCard,overflow:'hidden',marginBottom:18}}>
    <div style={{padding:'30px 22px',background:'linear-gradient(115deg,#064e3b,'+(menu?.brand_color||'#047857')+' 60%,#d97706)',color:'#fff',display:'flex',alignItems:'center',gap:20,flexWrap:'wrap'}}>
     {menu?.logo_url?<img src={menu.logo_url} alt="" style={{width:76,height:76,borderRadius:19,objectFit:'cover',background:'#fff'}}/>:<span style={{width:76,height:76,borderRadius:19,display:'grid',placeItems:'center',background:'rgba(255,255,255,.16)'}}><Coffee size={38}/></span>}
     <div style={{flex:1,minWidth:220}}><small style={{fontSize:10,letterSpacing:1.4,fontWeight:900,opacity:.8}}>{menu?.tagline||'GOOD FOOD · GOOD MOMENTS'}</small><h1 style={{fontSize:32,lineHeight:1.12,margin:'7px 0'}}>{menu?.name||info?.cafe_name||(loading?'Loading restaurant…':'Restaurant')}</h1><p style={{fontSize:13,lineHeight:1.55,margin:0,opacity:.9}}>{menu?.description||'Explore the menu and discover something delicious.'}</p></div>
    </div>
    <div style={{padding:16,display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:12,background:'#fff'}}>
     <label style={{display:'grid',gap:5,fontSize:11,fontWeight:800,color:'#57534e'}}>Choose a branch<select value={branchId} onChange={event=>{setBranchId(event.target.value);setCategory('All')}} style={{padding:10,border:'1px solid #d6d3d1',borderRadius:9,background:'#fff'}}>{(info?.branches||[]).map(branch=><option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
     <div style={{display:'grid',alignContent:'end',gap:4,fontSize:11,color:'#78716c'}}><b style={{display:'flex',alignItems:'center',gap:5,color:'#44403c'}}><MapPin size={14}/>{menu?.branch?.name||'Select a branch'}</b><span>{menu?.branch?.address||'Contact the restaurant for location details.'}</span></div>
    </div>
   </section>
   {loading&&<p role="status" style={{padding:16}}>Loading restaurant details…</p>}
   {message&&<p role="status" style={{padding:12,borderRadius:10,background:'#fff',fontSize:12,color:'#92400e'}}>{message}</p>}
   {menu&&<section style={{display:'grid',gap:14}}>
    {promotions.length>0&&<section style={{...pageCard,padding:15,display:'grid',gap:8,background:'linear-gradient(120deg,#ecfdf5,#fff)'}}>
     <b style={{fontSize:13,color:'#065f46'}}>Current guest offers</b>
     <div style={{display:'grid',gap:7}}>{promotions.map(promo=><div key={promo.id} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:9,flexWrap:'wrap'}}>
      <span style={{fontSize:12}}><b>{promo.title}</b> · {promo.discount_type==='percentage'?promo.discount_value+'% off':money(promo.discount_value)+' off'}{promo.min_order_paise>0?' · min. '+money(promo.min_order_paise):''}{promo.description?' · '+promo.description:''}{promo.once_per_customer?' · one per mobile':''}</span>
      <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(promo.code);setMessage('Promo code '+promo.code+' copied. Use it at QR checkout.')}catch{setMessage('Use promo code '+promo.code+' at QR checkout.')}}} style={{padding:'7px 10px',border:0,borderRadius:9,background:'#047857',color:'#fff',fontSize:11,fontWeight:900,letterSpacing:1}}>{promo.code} · Copy</button>
     </div>)}</div>
    </section>}
    <div style={{display:'flex',alignItems:'end',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}><div><small style={{color:'#047857',fontWeight:900,letterSpacing:1}}>OUR MENU</small><h2 style={{fontSize:23,margin:'4px 0'}}>Made fresh for you</h2></div><span style={{fontSize:11,color:'#78716c'}}>{visibleItems.length} items listed</span></div>
    <label style={{display:'flex',alignItems:'center',gap:8,padding:'11px 13px',border:'1px solid #e7e5e4',borderRadius:11,background:'#fff'}}><Search size={16}/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search dishes or ingredients…" style={{border:0,outline:0,flex:1,minWidth:0,font:'inherit'}}/></label>
    <div style={{display:'flex',gap:7,overflowX:'auto',paddingBottom:2}}>{categories.map(value=><button key={value} type="button" onClick={()=>setCategory(value)} style={{whiteSpace:'nowrap',border:'1px solid '+(category===value?'#047857':'#e7e5e4'),borderRadius:30,padding:'8px 13px',background:category===value?'#ecfdf5':'#fff',color:category===value?'#047857':'#57534e',fontSize:11,fontWeight:800}}>{value}</button>)}</div>
    {menuLoading&&<p role="status" style={{fontSize:12,color:'#78716c'}}>Loading this branch’s menu…</p>}
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))',gap:12}}>
     {visibleItems.map(item=><article key={item.id} style={{...pageCard,overflow:'hidden'}}>
      {item.image_url?<img src={item.image_url} alt={item.name} style={{width:'100%',height:155,objectFit:'cover'}}/>:<div style={{height:110,display:'grid',placeItems:'center',background:'linear-gradient(135deg,#ecfdf5,#fef3c7)',color:'#047857'}}><UtensilsCrossed size={34}/></div>}
      <div style={{padding:14}}><small style={{fontSize:10,color:'#047857',fontWeight:900}}>{(item as PublicItem&{category_name?:string}).category_name}</small><h3 style={{margin:'4px 0',fontSize:16}}>{item.name}</h3>{item.description&&<p style={{fontSize:11,lineHeight:1.55,color:'#78716c',margin:'6px 0'}}>{item.description}</p>}<b style={{fontSize:15,color:'#047857'}}>{money(item.price_paise)}</b>
       {(item.option_groups||[]).length>0&&<small style={{display:'block',marginTop:7,color:'#78716c'}}>Customisable · {(item.option_groups||[]).length} option group(s)</small>}
      </div>
     </article>)}
     {!visibleItems.length&&<p style={{gridColumn:'1/-1',padding:20,textAlign:'center',color:'#78716c',fontSize:12}}>No menu items match this search.</p>}
    </div>
    <section style={{...pageCard,padding:18,display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap',background:'linear-gradient(120deg,#fff,#f0fdf4)'}}>
     <div><b style={{fontSize:16}}>Planning a visit?</b><p style={{fontSize:11,color:'#78716c',margin:'4px 0 0'}}>Send a reservation request to this branch. The restaurant will confirm availability directly.</p></div>
     <a href={bookingUrl} style={{textDecoration:'none',display:'inline-flex',alignItems:'center',gap:7,padding:'10px 14px',background:'#047857',color:'#fff',borderRadius:9,fontSize:12,fontWeight:800}}>Request a table <ArrowUpRight size={15}/></a>
    </section>
   </section>}
    {menu&&<section style={{...pageCard,padding:16,marginTop:18,display:'grid',gap:8}}>
     <b style={{fontSize:13}}>Contact {menu.name}</b>
     <div style={{display:'flex',gap:10,flexWrap:'wrap',fontSize:11}}>
      {(menu.branch.phone||menu.contact_phone)&&<a href={'tel:'+(menu.branch.phone||menu.contact_phone)} style={{color:menu.brand_color,fontWeight:800}}>Call {menu.branch.phone||menu.contact_phone}</a>}
      {menu.contact_email&&<a href={'mailto:'+menu.contact_email} style={{color:menu.brand_color,fontWeight:800}}>{menu.contact_email}</a>}
      {menu.website_url&&<a href={menu.website_url} target="_blank" rel="noreferrer" style={{color:menu.brand_color,fontWeight:800}}>Website</a>}
      {menu.instagram_url&&<a href={menu.instagram_url} target="_blank" rel="noreferrer" style={{color:menu.brand_color,fontWeight:800}}>Instagram</a>}
      {menu.facebook_url&&<a href={menu.facebook_url} target="_blank" rel="noreferrer" style={{color:menu.brand_color,fontWeight:800}}>Facebook</a>}
     </div>
    </section>}
   <footer style={{textAlign:'center',color:'#78716c',fontSize:10,marginTop:28}}>Powered by Rivantoq · Menu prices and availability are set by the restaurant.</footer>
  </div>
 </main>
}
