import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Download, Palette, RefreshCw } from 'lucide-react'
import { supabase } from './lib/supabase'

type Promotion={id:string;title:string;code:string;description:string;discount_type:'percentage'|'fixed';discount_value:number;min_order_paise:number;max_discount_paise:number|null;branch_id:string|null;active:boolean}
type Aspect='portrait'|'square'|'story'
const money=(paise:number)=>'₹'+(paise/100).toLocaleString('en-IN',{maximumFractionDigits:2})
const input:React.CSSProperties={width:'100%',padding:11,border:'1px solid #d6d3d1',borderRadius:9,font:'inherit',background:'#fff'}
const label:React.CSSProperties={display:'grid',gap:5,fontSize:11,fontWeight:700,color:'#57534e'}
function wrapText(value:string,max:number){
 const words=value.trim().split(/\s+/).filter(Boolean)
 const lines:string[]=[]
 let line=''
 for(const word of words){
  const next=line?line+' '+word:word
  if(next.length>max&&line){lines.push(line);line=word}else line=next
 }
 if(line)lines.push(line)
 return lines.slice(0,4)
}
export default function CreativeStudio({cafeId,branchId,cafeName}:{cafeId:string;branchId:string;cafeName:string}){
 const [promotions,setPromotions]=useState<Promotion[]>([])
 const [selectedId,setSelectedId]=useState('')
 const [headline,setHeadline]=useState('A little something special')
 const [description,setDescription]=useState('Good food, good company and a reason to visit today.')
 const [callToAction,setCallToAction]=useState('Visit us today')
 const [aspect,setAspect]=useState<Aspect>('portrait')
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 const svgRef=useRef<SVGSVGElement>(null)

 useEffect(()=>{
  let alive=true
  async function load(){
   if(!supabase||!cafeId){setPromotions([]);return}
   const {data,error}=await supabase.from('cafe_promotions')
    .select('id,title,code,description,discount_type,discount_value,min_order_paise,max_discount_paise,branch_id,active')
    .eq('cafe_id',cafeId).eq('active',true).order('created_at',{ascending:false}).limit(100)
   if(!alive)return
   setPromotions(error?[]:(data||[]) as Promotion[])
  }
  void load()
  return()=>{alive=false}
 },[cafeId,branchId])

 const selected=promotions.find(item=>item.id===selectedId)||null
 const discountLabel=selected?(selected.discount_type==='percentage'?selected.discount_value+'% OFF':money(selected.discount_value)+' OFF'):'A GOOD DAY STARTS HERE'
 const finePrint=selected
  ? [selected.min_order_paise>0?'Minimum order '+money(selected.min_order_paise):'',selected.max_discount_paise!==null?'Maximum discount '+money(selected.max_discount_paise):''].filter(Boolean).join(' · ')
  : 'Ask our team about today’s specials.'
 const h=aspect==='square'?1080:aspect==='story'?1920:1350
 const titleLines=useMemo(()=>wrapText(headline,26),[headline])
 const descriptionLines=useMemo(()=>wrapText(description,38),[description])
 const caption=useMemo(()=>{
  const lines=[headline,description]
  if(selected)lines.push(discountLabel+' · Use code '+selected.code)
  lines.push(callToAction,'Visit '+cafeName,'#Rivantoq #GoodFood #LocalCafe')
  return lines.filter(Boolean).join('\n\n')
 },[headline,description,selected,discountLabel,callToAction,cafeName])

 async function exportPoster(){
  const svg=svgRef.current
  if(!svg)return
  setBusy(true);setMessage('')
  let objectUrl=''
  try{
   const markup=new XMLSerializer().serializeToString(svg)
   const svgBlob=new Blob([markup],{type:'image/svg+xml;charset=utf-8'})
   objectUrl=URL.createObjectURL(svgBlob)
   const image=new Image()
   await new Promise<void>((resolve,reject)=>{
    image.onload=()=>resolve()
    image.onerror=()=>reject(new Error('The poster preview could not be prepared for export.'))
    image.src=objectUrl
   })
   const canvas=document.createElement('canvas')
   canvas.width=1080;canvas.height=h
   const ctx=canvas.getContext('2d')
   if(!ctx)throw new Error('Image export is not available in this browser.')
   ctx.drawImage(image,0,0,1080,h)
   const png=await new Promise<Blob>((resolve,reject)=>{
    canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('The PNG file could not be created.')),'image/png')
   })
   const pngUrl=URL.createObjectURL(png)
   const anchor=document.createElement('a')
   anchor.href=pngUrl
   anchor.download='Rivantoq-promo-'+(selected?.code||'poster')+'.png'
   document.body.appendChild(anchor);anchor.click();anchor.remove()
   URL.revokeObjectURL(pngUrl)
   setMessage('Poster exported as a PNG image.')
  }catch(error){
   setMessage(error instanceof Error?error.message:'Could not export this poster.')
  }finally{
   if(objectUrl)URL.revokeObjectURL(objectUrl)
   setBusy(false)
  }
 }
 async function copyCaption(){
  try{await navigator.clipboard.writeText(caption);setMessage('Social caption copied.')}
  catch{setMessage('Clipboard access is unavailable. You can select and copy the caption below.')}
 }
 const width=360
 const previewHeight=width*h/1080
 const titleStartY=Math.max(365, h*0.34)
 const descriptionStartY=titleStartY+titleLines.length*66+30
 const codeY=Math.max(descriptionStartY+descriptionLines.length*43+72,h*0.72)
 const actionY=Math.min(codeY+145,h-175)

 return <div style={{display:'grid',gap:13,marginTop:18}}>
  <section style={{border:'1px solid #e7e5e4',borderRadius:15,padding:15,background:'linear-gradient(130deg,#ecfdf5,#fff 65%,#fffbeb)'}}>
   <div style={{display:'flex',alignItems:'center',gap:8,color:'#047857',fontSize:10,fontWeight:900,letterSpacing:1.2}}><Palette size={15}/> RIVANTOQ CREATIVE STUDIO</div>
   <h3 style={{fontSize:18,margin:'6px 0'}}>Make a branded promotion</h3>
   <p style={{fontSize:11,color:'#78716c',lineHeight:1.6,margin:0}}>Build a ready-to-share poster and caption from your restaurant name and a real promotion. Prices and promo codes are pulled from the offer record, not invented by the design.</p>
  </section>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(250px,1fr))',gap:14,alignItems:'start'}}>
   <section style={{display:'grid',gap:10,border:'1px solid #e7e5e4',borderRadius:13,padding:14,background:'#fff'}}>
    <label style={label}>Promotion (optional)<select value={selectedId} onChange={e=>{const row=promotions.find(item=>item.id===e.target.value)||null;setSelectedId(e.target.value);if(row){setHeadline(row.title);setDescription(row.description||'A special offer from '+cafeName)}}} style={input}><option value="">General café poster</option>{promotions.filter(row=>!row.branch_id||row.branch_id===branchId).map(row=><option key={row.id} value={row.id}>{row.title} · {row.code}</option>)}</select></label>
    <label style={label}>Headline<input value={headline} maxLength={80} onChange={e=>setHeadline(e.target.value)} style={input}/></label>
    <label style={label}>Description<textarea rows={3} maxLength={180} value={description} onChange={e=>setDescription(e.target.value)} style={{...input,resize:'vertical'}}/></label>
    <label style={label}>Call to action<input maxLength={50} value={callToAction} onChange={e=>setCallToAction(e.target.value)} style={input}/></label>
    <label style={label}>Poster format<select value={aspect} onChange={e=>setAspect(e.target.value as Aspect)} style={input}><option value="portrait">Portrait · 4:5 social post</option><option value="square">Square · 1:1 post</option><option value="story">Story · 9:16</option></select></label>
    {selected&&<div style={{padding:10,borderRadius:9,background:'#f0fdf4',fontSize:11,color:'#065f46'}}><b>{selected.code}</b> · {discountLabel}<small style={{display:'block',marginTop:4}}>{finePrint||'No additional conditions'}</small></div>}
    <button type="button" className="btn" onClick={()=>void exportPoster()} disabled={busy} style={{justifyContent:'center'}}><Download size={15}/>{busy?'Preparing PNG…':'Download poster PNG'}</button>
    <button type="button" className="outline-btn" onClick={()=>void copyCaption()} style={{justifyContent:'center'}}><Copy size={15}/>Copy social caption</button>
    {message&&<p role="status" style={{fontSize:11,color:'#166534',margin:0}}>{message}</p>}
   </section>
   <section style={{display:'grid',gap:10,justifyItems:'center',border:'1px solid #e7e5e4',borderRadius:13,padding:14,background:'#f8faf9'}}>
    <div style={{fontSize:11,fontWeight:800,color:'#57534e',justifySelf:'stretch'}}>LIVE POSTER PREVIEW</div>
    <div style={{width:'min(100%,360px)',aspectRatio:'1080 / '+h,background:'#064e3b',borderRadius:12,overflow:'hidden',boxShadow:'0 14px 35px rgba(0,0,0,.15)'}}>
     <svg ref={svgRef} viewBox={'0 0 1080 '+h} width="100%" height="100%" role="img" aria-label={'Promotion poster for '+cafeName}>
      <defs>
       <linearGradient id="rivantoq-poster-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#064e3b"/><stop offset="55%" stopColor="#047857"/><stop offset="100%" stopColor="#b45309"/></linearGradient>
       <radialGradient id="rivantoq-poster-glow"><stop offset="0%" stopColor="#fef3c7" stopOpacity=".55"/><stop offset="100%" stopColor="#fef3c7" stopOpacity="0"/></radialGradient>
      </defs>
      <rect width="1080" height={h} fill="url(#rivantoq-poster-bg)"/>
      <circle cx="940" cy="220" r="470" fill="url(#rivantoq-poster-glow)"/>
      <circle cx="80" cy={h-120} r="360" fill="#052e22" opacity=".28"/>
      <path d={'M0 '+(h*.78)+' Q300 '+(h*.7)+' 560 '+(h*.84)+' T1080 '+(h*.72)+' V'+h+' H0Z'} fill="#022c22" opacity=".32"/>
      <rect x="70" y="70" width="940" height={h-140} rx="44" fill="none" stroke="#ffffff" strokeOpacity=".18" strokeWidth="3"/>
      <circle cx="135" cy="150" r="38" fill="#ffffff" fillOpacity=".16"/>
      <text x="135" y="163" textAnchor="middle" fontSize="42" fontWeight="900" fill="#fff">R</text>
      <text x="195" y="145" fontSize="30" fontWeight="800" fill="#fff">Rivantoq</text>
      <text x="195" y="181" fontSize="17" letterSpacing="4" fill="#d1fae5">GOOD FOOD · GOOD MOMENTS</text>
      <rect x="120" y="245" width="410" height="52" rx="26" fill="#fef3c7"/>
      <text x="325" y="279" textAnchor="middle" fontSize="20" fontWeight="900" letterSpacing="3" fill="#78350f">A CAFÉ SPECIAL</text>
      <text x="120" y={titleStartY} fontSize="66" fontWeight="900" fill="#fff">{titleLines.map((line,i)=><tspan key={i} x="120" dy={i===0?0:75}>{line}</tspan>)}</text>
      {selected&&<text x="120" y={titleStartY+titleLines.length*75+50} fontSize="68" fontWeight="900" fill="#fde68a">{discountLabel}</text>}
      <text x="120" y={descriptionStartY+(selected?100:0)} fontSize="30" fill="#ecfdf5">{descriptionLines.map((line,i)=><tspan key={i} x="120" dy={i===0?0:44}>{line}</tspan>)}</text>
      {selected&&<g>
       <rect x="120" y={codeY} width="840" height="112" rx="22" fill="#fff"/>
       <text x="160" y={codeY+40} fontSize="19" fontWeight="800" letterSpacing="3" fill="#78716c">USE PROMO CODE</text>
       <text x="160" y={codeY+82} fontSize="39" fontWeight="900" letterSpacing="4" fill="#065f46">{selected.code}</text>
      </g>}
      <rect x="120" y={actionY} width="840" height="94" rx="22" fill="#fef3c7"/>
      <text x="540" y={actionY+60} textAnchor="middle" fontSize="34" fontWeight="900" fill="#78350f">{callToAction}</text>
      <text x="120" y={h-110} fontSize="22" fontWeight="800" fill="#fff">{cafeName}</text>
      <text x="960" y={h-110} textAnchor="end" fontSize="17" fill="#d1fae5">Powered by Rivantoq</text>
     </svg>
    </div>
    <div style={{fontSize:10,color:'#78716c',textAlign:'center'}}>Export creates a PNG at 1080 px wide. Check your offer terms before sharing.</div>
   </section>
  </div>
  <section style={{border:'1px solid #e7e5e4',borderRadius:12,padding:13,background:'#fff'}}>
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8}}><b style={{fontSize:12}}>Ready-to-copy caption</b><button type="button" className="outline-btn" style={{width:'auto',padding:'6px 9px'}} onClick={()=>void copyCaption()}><Copy size={13}/>Copy</button></div>
   <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',font:'inherit',fontSize:12,color:'#57534e',lineHeight:1.6,margin:'10px 0 0'}}>{caption}</pre>
  </section>
 </div>
}
