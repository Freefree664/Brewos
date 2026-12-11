import { useEffect, useState, type FormEvent } from 'react'
import { Globe2, Save, ExternalLink } from 'lucide-react'
import { supabase } from './lib/supabase'

type Branch={id:string;name:string}
type CafeSettings={name:string;slug:string;description:string|null;logo_url:string|null;contact_email:string|null;contact_phone:string|null;tagline:string|null;brand_color:string|null;website_url:string|null;instagram_url:string|null;facebook_url:string|null}
type BranchSettings={id:string;name:string;address:string|null;phone:string|null}
const field:React.CSSProperties={display:'block',width:'100%',padding:11,border:'1px solid #d6d3d1',borderRadius:9,background:'#fff',font:'inherit',color:'#292524'}
const label:React.CSSProperties={display:'grid',gap:5,fontSize:11,color:'#57534e',fontWeight:700}
function checkedUrl(value:string,host?:string){
 if(!value.trim())return true
 try{
  const u=new URL(value.trim())
  return u.protocol==='https:'&&(!host||u.hostname===host||u.hostname==='www.'+host)
 }catch{return false}
}
export default function WebsiteSettingsEditor({cafeId,branchId,branches}:{cafeId:string;branchId:string;branches:Branch[]}){
 const [settings,setSettings]=useState<CafeSettings|null>(null)
 const [branch,setBranch]=useState<BranchSettings|null>(null)
 const [description,setDescription]=useState('')
 const [tagline,setTagline]=useState('')
 const [brandColor,setBrandColor]=useState('#047857')
 const [contactEmail,setContactEmail]=useState('')
 const [contactPhone,setContactPhone]=useState('')
 const [websiteUrl,setWebsiteUrl]=useState('')
 const [instagramUrl,setInstagramUrl]=useState('')
 const [facebookUrl,setFacebookUrl]=useState('')
 const [branchName,setBranchName]=useState('')
 const [branchAddress,setBranchAddress]=useState('')
 const [branchPhone,setBranchPhone]=useState('')
 const [logoFile,setLogoFile]=useState<File|null>(null)
 const [logoPreview,setLogoPreview]=useState('')
 const [busy,setBusy]=useState(false)
 const [loading,setLoading]=useState(false)
 const [message,setMessage]=useState('')
 useEffect(()=>{
  if(!logoPreview.startsWith('blob:'))return
  const objectUrl=logoPreview
  return()=>URL.revokeObjectURL(objectUrl)
 },[logoPreview])

 useEffect(()=>{
  let alive=true
  async function load(){
   if(!supabase||!cafeId){setSettings(null);setBranch(null);return}
   setLoading(true);setMessage('')
   const [cafeResult,branchResult]=await Promise.all([
    supabase.from('cafes').select('name,slug,description,logo_url,contact_email,contact_phone,tagline,brand_color,website_url,instagram_url,facebook_url').eq('id',cafeId).maybeSingle(),
    branchId?supabase.from('branches').select('id,name,address,phone').eq('id',branchId).eq('cafe_id',cafeId).maybeSingle():Promise.resolve({data:null,error:null})
   ])
   if(!alive)return
   setLoading(false)
   if(cafeResult.error||!cafeResult.data){setMessage(cafeResult.error?.message||'Could not load restaurant profile.');return}
   const cafe=cafeResult.data as unknown as CafeSettings
   setSettings(cafe)
   setDescription(cafe.description||'');setTagline(cafe.tagline||'');setBrandColor(cafe.brand_color||'#047857')
   setContactEmail(cafe.contact_email||'');setContactPhone(cafe.contact_phone||'')
   setWebsiteUrl(cafe.website_url||'');setInstagramUrl(cafe.instagram_url||'');setFacebookUrl(cafe.facebook_url||'')
   setLogoPreview(cafe.logo_url||'');setLogoFile(null)
   if(branchResult.data){
    const b=branchResult.data as BranchSettings
    setBranch(b);setBranchName(b.name);setBranchAddress(b.address||'');setBranchPhone(b.phone||'')
   }else{setBranch(null);setBranchName('');setBranchAddress('');setBranchPhone('')}
  }
  void load()
  return()=>{alive=false}
 },[cafeId,branchId])

 function chooseLogo(file:File|null){
  setMessage('')
  if(!file){setLogoFile(null);setLogoPreview(settings?.logo_url||'');return}
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){
   setMessage('Choose a JPG, PNG or WebP logo smaller than 5 MB.');return
  }
  setLogoFile(file);setLogoPreview(URL.createObjectURL(file))
 }

 async function saveSite(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(!supabase||!cafeId)return
  if(!checkedUrl(websiteUrl)){setMessage('Website link must start with https://');return}
  if(!checkedUrl(instagramUrl,'instagram.com')){setMessage('Use a valid https://instagram.com/ profile link.');return}
  if(!checkedUrl(facebookUrl,'facebook.com')){setMessage('Use a valid https://facebook.com/ page link.');return}
  if(!/^#[0-9A-Fa-f]{6}$/.test(brandColor)){setMessage('Choose a valid six-digit brand colour.');return}
  setBusy(true);setMessage('')
  let logoUrl=settings?.logo_url||null
  let uploadedPath=''
  if(logoFile){
   const ext=logoFile.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g,'')||'png'
   uploadedPath=cafeId+'/site-logo-'+crypto.randomUUID()+'.'+ext
   const {error}=await supabase.storage.from('menu-item-images').upload(uploadedPath,logoFile,{upsert:false,contentType:logoFile.type,cacheControl:'3600'})
   if(error){setBusy(false);setMessage('Logo upload failed: '+error.message);return}
   logoUrl=supabase.storage.from('menu-item-images').getPublicUrl(uploadedPath).data.publicUrl
  }
  const {data,error}=await supabase.from('cafes').update({
   description:description.trim()||null,tagline:tagline.trim(),brand_color:brandColor,
   contact_email:contactEmail.trim()||null,contact_phone:contactPhone.trim()||null,
   website_url:websiteUrl.trim()||null,instagram_url:instagramUrl.trim()||null,
   facebook_url:facebookUrl.trim()||null,logo_url:logoUrl,updated_at:new Date().toISOString()
  }).eq('id',cafeId).select('name,slug,description,logo_url,contact_email,contact_phone,tagline,brand_color,website_url,instagram_url,facebook_url').maybeSingle()
  setBusy(false)
  if(error||!data){
   if(uploadedPath)await supabase.storage.from('menu-item-images').remove([uploadedPath])
   setMessage(error?.message||'Could not save website settings. Only café owners can update these details.')
   return
  }
  setSettings(data as unknown as CafeSettings);setLogoPreview(logoUrl||'');setLogoFile(null)
  setMessage('Public restaurant website settings saved.')
 }

 async function saveBranch(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(!supabase||!branchId)return
  if(!branchName.trim()){setMessage('Branch name is required.');return}
  setBusy(true);setMessage('')
  const {data,error}=await supabase.from('branches').update({
   name:branchName.trim(),address:branchAddress.trim()||null,phone:branchPhone.trim()||null
  }).eq('id',branchId).eq('cafe_id',cafeId).select('id,name,address,phone').maybeSingle()
  setBusy(false)
  if(error||!data){setMessage(error?.message||'Could not update this branch.');return}
  setBranch(data as BranchSettings)
  setMessage('Branch details saved. The public site will show the updated address and phone.')
 }

 const siteUrl=settings?.slug?window.location.origin+import.meta.env.BASE_URL+'?cafe='+encodeURIComponent(settings.slug):''
 return <div style={{display:'grid',gap:13,marginTop:18}}>
  <section style={{border:'1px solid #e7e5e4',borderRadius:15,padding:15,background:'linear-gradient(130deg,#ecfdf5,#fff 70%,#fffbeb)'}}>
   <div style={{display:'flex',alignItems:'center',gap:8,color:'#047857',fontSize:10,fontWeight:900,letterSpacing:1.2}}><Globe2 size={15}/> RIVANTOQ WEBSITE STUDIO</div>
   <h3 style={{fontSize:18,margin:'6px 0'}}>Your public restaurant page</h3>
   <p style={{fontSize:11,color:'#78716c',lineHeight:1.6,margin:0}}>Update the brand details, logo, contact information and branch address guests see on your restaurant mini-site.</p>
   {siteUrl&&<a href={siteUrl} target="_blank" rel="noreferrer" style={{display:'inline-flex',alignItems:'center',gap:6,marginTop:10,fontSize:12,fontWeight:800,color:'#047857',overflowWrap:'anywhere'}}><ExternalLink size={14}/> Open public website</a>}
  </section>
  {loading&&<p role="status" style={{fontSize:12,color:'#78716c'}}>Loading website settings…</p>}
  <form onSubmit={saveSite} style={{display:'grid',gap:11,padding:14,border:'1px solid #e7e5e4',borderRadius:14,background:'#fff'}}>
   <b style={{fontSize:14}}>Brand identity · {settings?.name||'Restaurant'}</b>
   <label style={label}>Tagline<input maxLength={120} value={tagline} onChange={e=>setTagline(e.target.value)} placeholder="Good food, good moments" style={field}/></label>
   <label style={label}>About the restaurant<textarea rows={4} maxLength={800} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Tell guests what makes your café special…" style={{...field,resize:'vertical'}}/></label>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:10}}>
    <label style={label}>Brand colour<input type="color" value={brandColor} onChange={e=>setBrandColor(e.target.value)} style={{...field,height:45,padding:5}}/></label>
    <label style={label}>Logo image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>chooseLogo(e.target.files?.[0]||null)} style={{...field,padding:8}}/><small style={{fontWeight:400,color:'#78716c'}}>JPG, PNG or WebP · max 5 MB</small></label>
   </div>
   {logoPreview&&<img src={logoPreview} alt="Restaurant logo preview" style={{width:100,height:100,objectFit:'contain',borderRadius:12,border:'1px solid #e7e5e4',padding:8,background:'#fff'}}/>}
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:9}}>
    <label style={label}>Public contact phone<input maxLength={25} value={contactPhone} onChange={e=>setContactPhone(e.target.value)} placeholder="+91…" style={field}/></label>
    <label style={label}>Public contact email<input type="email" maxLength={254} value={contactEmail} onChange={e=>setContactEmail(e.target.value)} placeholder="hello@example.com" style={field}/></label>
   </div>
   <label style={label}>Website URL (optional)<input type="url" value={websiteUrl} onChange={e=>setWebsiteUrl(e.target.value)} placeholder="https://example.com" style={field}/></label>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:9}}>
    <label style={label}>Instagram profile<input type="url" value={instagramUrl} onChange={e=>setInstagramUrl(e.target.value)} placeholder="https://instagram.com/yourcafe" style={field}/></label>
    <label style={label}>Facebook page<input type="url" value={facebookUrl} onChange={e=>setFacebookUrl(e.target.value)} placeholder="https://facebook.com/yourcafe" style={field}/></label>
   </div>
   <button type="submit" className="btn" disabled={busy||loading} style={{justifyContent:'center'}}><Save size={15}/>{busy?'Saving…':'Save website profile'}</button>
  </form>
  <form onSubmit={saveBranch} style={{display:'grid',gap:10,padding:14,border:'1px solid #e7e5e4',borderRadius:14,background:'#fff'}}>
   <b style={{fontSize:14}}>Branch information</b>
   <label style={label}>Selected branch<select value={branchId} disabled style={field}>{branches.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
   {branch&&<>
    <label style={label}>Branch name<input required maxLength={100} value={branchName} onChange={e=>setBranchName(e.target.value)} style={field}/></label>
    <label style={label}>Address<input maxLength={300} value={branchAddress} onChange={e=>setBranchAddress(e.target.value)} placeholder="Street, area, city" style={field}/></label>
    <label style={label}>Branch phone<input maxLength={25} value={branchPhone} onChange={e=>setBranchPhone(e.target.value)} placeholder="Branch contact number" style={field}/></label>
    <button type="submit" className="outline-btn" disabled={busy} style={{justifyContent:'center'}}><Save size={14}/>Save branch details</button>
   </>}
   {!branch&&<p style={{fontSize:11,color:'#78716c',margin:0}}>Choose an active branch in Operations to edit its public details.</p>}
  </form>
  {message&&<p role="status" style={{padding:11,borderRadius:9,background:'#f0fdf4',color:'#166534',fontSize:12,overflowWrap:'anywhere'}}>{message}</p>}
  <p style={{fontSize:10,color:'#78716c',lineHeight:1.5}}>Site branding changes are restricted by the café-owner database policy. The logo uses the existing menu-image storage bucket; private restaurant records remain protected by row-level security.</p>
 </div>
}
