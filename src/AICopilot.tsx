import { useState } from 'react'
import { Copy, Sparkles, WandSparkles } from 'lucide-react'
import { supabase } from './lib/supabase'

type Task = 'promo' | 'menu' | 'review' | 'operations'
const tasks: Array<{id:Task;label:string;hint:string;placeholder:string}> = [
 {id:'promo',label:'Promotion copy',hint:'Write a clear, appealing offer and social caption.',placeholder:'Describe the offer, audience, dates and any exact conditions. Do not include customer personal data.'},
 {id:'menu',label:'Menu description',hint:'Create an appetising but accurate dish description.',placeholder:'Dish name, ingredients, cooking style, spice level and dietary facts you have verified.'},
 {id:'review',label:'Review response',hint:'Draft a polite, professional response to guest feedback.',placeholder:'Paste the review without the guest name, phone number, order ID or other identifying details.'},
 {id:'operations',label:'Business suggestions',hint:'Turn a challenge into practical next steps.',placeholder:'Describe the café challenge and any non-sensitive figures you want considered.'}
]
export default function AICopilot({cafeId,cafeName,branchId}:{cafeId:string;cafeName:string;branchId:string}) {
 const [task,setTask]=useState<Task>('promo')
 const [context,setContext]=useState('')
 const [result,setResult]=useState('')
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 async function generate(){
  if(!supabase||!cafeId){setError('Sign in to an authorised café workspace first.');return}
  if(context.trim().length<8){setError('Add a little more context so the draft is useful.');return}
  setBusy(true);setError('');setResult('')
  try{
   const {data,error:invokeError}=await supabase.functions.invoke('rivantoq-ai-copilot',{body:{cafe_id:cafeId,branch_id:branchId||null,cafe_name:cafeName,task,context:context.trim()}})
   if(invokeError)throw invokeError
   if(data?.error)throw new Error(String(data.error))
   if(typeof data?.text!=='string'||!data.text.trim())throw new Error('The AI service returned an empty response.')
   setResult(data.text)
  }catch(e){
   const message=e instanceof Error?e.message:'The AI request could not be completed.'
   setError(message.includes('Failed to send a request')?'The AI service is not reachable. Check the deployment and try again.':message)
  }finally{setBusy(false)}
 }
 async function copyResult(){
  try{await navigator.clipboard.writeText(result);setError('Copied to clipboard.')}
  catch{setError('Clipboard is unavailable. Select the result and copy it manually.')}
 }
 const selected=tasks.find(x=>x.id===task)!
 return <div style={{display:'grid',gap:14,marginTop:18}}>
  <section style={{border:'1px solid #d1fae5',borderRadius:16,padding:16,background:'linear-gradient(130deg,#ecfdf5,#fff 68%,#fffbeb)'}}>
   <div style={{display:'flex',alignItems:'center',gap:8,color:'#047857',fontSize:10,fontWeight:900,letterSpacing:1.2}}><Sparkles size={15}/> RIVANTOQ AI COPILOT</div>
   <h3 style={{fontSize:20,margin:'7px 0 4px'}}>A practical assistant for {cafeName}</h3>
   <p style={{fontSize:11,color:'#78716c',lineHeight:1.6,margin:0}}>Draft promotions, menu copy, guest responses and operating ideas. Review every suggestion before publishing or acting on it.</p>
  </section>
  <section style={{display:'grid',gap:12,border:'1px solid #e7e5e4',borderRadius:14,padding:15,background:'#fff'}}>
   <label style={{display:'grid',gap:5,fontSize:11,fontWeight:800,color:'#57534e'}}>What do you need?
    <select value={task} onChange={e=>{setTask(e.target.value as Task);setResult('');setError('')}} style={{padding:11,border:'1px solid #d6d3d1',borderRadius:9,background:'#fff',font:'inherit'}}>
     {tasks.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}
    </select>
   </label>
   <p style={{fontSize:11,color:'#78716c',margin:0}}>{selected.hint}</p>
   <label style={{display:'grid',gap:5,fontSize:11,fontWeight:800,color:'#57534e'}}>Your context
    <textarea rows={6} maxLength={3000} value={context} onChange={e=>setContext(e.target.value)} placeholder={selected.placeholder} style={{width:'100%',padding:11,border:'1px solid #d6d3d1',borderRadius:9,resize:'vertical',font:'inherit',fontSize:12}}/>
   </label>
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'}}>
    <small style={{fontSize:10,color:'#78716c'}}>{context.length}/3000 characters · Do not enter payment or customer personal data.</small>
    <button type="button" className="btn" disabled={busy||!context.trim()} onClick={()=>void generate()} style={{width:'auto',justifyContent:'center'}}><WandSparkles size={15}/>{busy?'Generating…':'Generate with AI'}</button>
   </div>
   {error&&<p role="status" style={{fontSize:11,color:error.startsWith('Copied')?'#047857':'#b91c1c',margin:0}}>{error}</p>}
  </section>
  {result&&<section style={{border:'1px solid #bbf7d0',borderRadius:14,padding:15,background:'#f0fdf4'}}>
   <div style={{display:'flex',justifyContent:'space-between',gap:10,alignItems:'center'}}><b style={{fontSize:13,color:'#065f46'}}>AI draft · review before use</b><button type="button" className="outline-btn" onClick={()=>void copyResult()} style={{width:'auto',padding:'7px 10px'}}><Copy size={13}/>Copy</button></div>
   <div style={{whiteSpace:'pre-wrap',fontSize:12,lineHeight:1.7,color:'#292524',marginTop:10}}>{result}</div>
  </section>}
  <p style={{fontSize:10,lineHeight:1.6,color:'#78716c',margin:0}}>Availability: this panel requires the café owner to configure the OPENAI_API_KEY as a Supabase Edge Function secret. The key is never entered into this website or stored in the browser. AI output can be inaccurate; verify prices, ingredients, allergens, promotions and business decisions independently.</p>
 </div>
}
