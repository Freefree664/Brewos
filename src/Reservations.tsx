import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import { CalendarDays, Check, Clock3, Copy, XCircle } from 'lucide-react'
import { supabase } from './lib/supabase'

type BookingBranch = { id: string; name: string; address?: string | null }
type Reservation = { id: string; customer_name: string; customer_phone: string; party_size: number; starts_at: string; notes: string; status: string; created_at: string }
type WaitlistEntry = { id: string; customer_name: string; customer_phone: string; party_size: number; notes: string; status: string; created_at: string }
type PublicInfo = { cafe_name: string; branches: BookingBranch[] }

const field: CSSProperties = { width: '100%', padding: 12, border: '1px solid #d6d3d1', borderRadius: 10, background: '#fff', color: '#292524', font: 'inherit' }
const label: CSSProperties = { display: 'grid', gap: 6, color: '#57534e', fontSize: 12, fontWeight: 700 }
const card: CSSProperties = { border: '1px solid #e7e5e4', borderRadius: 14, padding: 14, background: '#fff' }
const muted: CSSProperties = { color: '#78716c', fontSize: 11, lineHeight: 1.5 }
const localDateTime = (date: Date) => {
  const pad = (value: number) => String(value).padStart(2, '0')
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + 'T' + pad(date.getHours()) + ':' + pad(date.getMinutes())
}
const moneylessDate = (value: string) => new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })

export function PublicReservationPage({ slug }: { slug: string }) {
  const [info, setInfo] = useState<PublicInfo | null>(null)
  const [branchId, setBranchId] = useState('')
  const [requestType, setRequestType] = useState<'reservation' | 'waitlist'>('reservation')
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [partySize, setPartySize] = useState(2)
  const [startsAt, setStartsAt] = useState(() => localDateTime(new Date(Date.now() + 2 * 60 * 60 * 1000)))
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [sent, setSent] = useState(false)

  useEffect(() => {
    let active = true
    async function load() {
      if (!supabase) { setLoading(false); setMessage('Booking is temporarily unavailable. Please contact the café directly.'); return }
      const { data, error } = await supabase.rpc('get_public_reservation_info', { p_slug: slug })
      if (!active) return
      setLoading(false)
      if (error || !data) { setMessage('This café booking link is unavailable. Please check the link or contact the café.'); return }
      const result = data as PublicInfo
      const branches = Array.isArray(result.branches) ? result.branches : []
      setInfo({ cafe_name: String(result.cafe_name || 'Rivantoq café'), branches })
      const branchHint = new URLSearchParams(window.location.search).get('branch') || ''
      setBranchId(branches.some(branch => branch.id === branchHint) ? branchHint : (branches[0]?.id || ''))
    }
    void load()
    return () => { active = false }
  }, [slug])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !info || !branchId) return
    if (!customerName.trim() || !/^\+?[0-9][0-9 -]{5,18}$/.test(customerPhone.trim())) {
      setMessage('Enter your name and a valid phone number.')
      return
    }
    setBusy(true); setMessage(''); setSent(false)
    try {
      const args = {
        p_slug: slug,
        p_branch_id: branchId,
        p_customer_name: customerName.trim(),
        p_customer_phone: customerPhone.trim(),
        p_party_size: partySize,
        p_notes: notes.trim()
      }
      const result = requestType === 'reservation'
        ? await supabase.rpc('create_public_reservation', { ...args, p_starts_at: new Date(startsAt).toISOString() })
        : await supabase.rpc('join_public_waitlist', args)
      if (result.error) { setMessage(result.error.message || 'We could not submit your request. Please try again.'); return }
      setSent(true)
      setMessage(requestType === 'reservation'
        ? 'Your reservation request has been sent. The café will contact you to confirm availability.'
        : 'You have been added to the waitlist request. Please check with café staff for your current place and estimated wait.')
      setCustomerName(''); setCustomerPhone(''); setNotes('')
    } catch {
      setMessage('A connection problem stopped the request. Please check your internet and try again.')
    } finally { setBusy(false) }
  }

  const minTime = localDateTime(new Date(Date.now() + 15 * 60 * 1000))
  return <main style={{ minHeight: '100vh', background: 'linear-gradient(145deg,#f5ebd8,#f0fdf4 60%,#fff)', padding: '28px 16px', color: '#292524' }}>
    <div style={{ maxWidth: 620, margin: '0 auto' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
        <span style={{ width: 42, height: 42, display: 'grid', placeItems: 'center', borderRadius: 14, background: '#047857', color: '#fff', fontWeight: 900, fontSize: 20 }}>R</span>
        <div><b style={{ fontSize: 18 }}>Rivantoq</b><small style={{ display: 'block', color: '#78716c', fontSize: 10, letterSpacing: 1.2 }}>TABLE RESERVATIONS</small></div>
      </header>
      <section style={{ ...card, padding: 22, boxShadow: '0 18px 48px rgba(41,37,36,.08)' }}>
        <div style={{ color: '#047857', fontSize: 10, fontWeight: 900, letterSpacing: 1.4 }}>PLAN A GOOD MOMENT</div>
        <h1 style={{ margin: '7px 0', fontSize: 29, lineHeight: 1.15 }}>{info?.cafe_name || (loading ? 'Loading café…' : 'Café booking')}</h1>
        <p style={{ ...muted, fontSize: 13 }}>Send a table request or join the walk-in waitlist. The café team will confirm the details with you.</p>
        {loading && <p role="status" style={muted}>Loading booking details…</p>}
        {!loading && info && info.branches.length === 0 && <p role="alert" style={{ padding: 12, background: '#fffbeb', color: '#92400e', borderRadius: 9, fontSize: 12 }}>This café has no active branches available for booking yet.</p>}
        {info && info.branches.length > 0 && <form onSubmit={submit} style={{ display: 'grid', gap: 13, marginTop: 17 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" onClick={() => { setRequestType('reservation'); setMessage(''); setSent(false) }} className={requestType === 'reservation' ? 'btn' : 'outline-btn'} style={{ width: 'auto', justifyContent: 'center' }}><CalendarDays size={15}/> Reservation</button>
            <button type="button" onClick={() => { setRequestType('waitlist'); setMessage(''); setSent(false) }} className={requestType === 'waitlist' ? 'btn' : 'outline-btn'} style={{ width: 'auto', justifyContent: 'center' }}><Clock3 size={15}/> Walk-in waitlist</button>
          </div>
          <label style={label}>Branch<select required value={branchId} onChange={event => setBranchId(event.target.value)} style={field}>{info.branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}{branch.address ? ' · ' + branch.address : ''}</option>)}</select></label>
          <label style={label}>Your name<input required minLength={1} maxLength={100} value={customerName} onChange={event => setCustomerName(event.target.value.slice(0,100))} style={field} placeholder="Name for the request"/></label>
          <label style={label}>Mobile number<input required type="tel" maxLength={20} value={customerPhone} onChange={event => setCustomerPhone(event.target.value.slice(0,20))} style={field} placeholder="+91 98765 43210"/></label>
          <label style={label}>Party size<select value={partySize} onChange={event => setPartySize(Number(event.target.value))} style={field}>{Array.from({length:20},(_,index)=>index+1).map(size=><option value={size} key={size}>{size} {size===1?'person':'people'}</option>)}</select></label>
          {requestType === 'reservation' && <label style={label}>Requested date and time<input required type="datetime-local" value={startsAt} min={minTime} max={localDateTime(new Date(Date.now()+90*24*60*60*1000))} onChange={event => setStartsAt(event.target.value)} style={field}/></label>}
          <label style={label}>Notes (optional)<textarea maxLength={500} value={notes} onChange={event => setNotes(event.target.value)} rows={3} style={{ ...field, resize: 'vertical' }} placeholder="Any accessibility or seating requests?"/></label>
          <button className="btn" disabled={busy || !branchId} style={{ width: '100%', justifyContent: 'center', padding: 13 }}>{busy ? 'Sending request…' : requestType === 'reservation' ? 'Request a table' : 'Join waitlist'} <Check size={16}/></button>
        </form>}
        {message && <p role="status" style={{ marginTop: 14, padding: 12, borderRadius: 9, background: sent ? '#ecfdf5' : '#f5f5f4', color: sent ? '#065f46' : '#57534e', fontSize: 12, lineHeight: 1.6 }}>{message}</p>}
        <p style={{ ...muted, marginTop: 16 }}>A request is not a confirmed booking. The café team must confirm availability. Rivantoq does not send automatic text or email confirmations yet.</p>
      </section>
      <p style={{ textAlign: 'center', color: '#78716c', fontSize: 10, marginTop: 16 }}>Powered by Rivantoq</p>
    </div>
  </main>
}

export default function ReservationsDashboard({ cafeId, branchId, cafeSlug }: { cafeId: string; branchId: string; cafeSlug: string }) {
  const [view, setView] = useState<'reservations' | 'waitlist'>('reservations')
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  const refresh = useCallback(async () => {
    if (!supabase || !cafeId || !branchId) { setReservations([]); setWaitlist([]); return }
    setLoading(true)
    const [reservationResult, waitlistResult] = await Promise.all([
      supabase.from('reservation_requests').select('id,customer_name,customer_phone,party_size,starts_at,notes,status,created_at').eq('cafe_id',cafeId).eq('branch_id',branchId).order('starts_at',{ascending:true}).limit(100),
      supabase.from('waitlist_entries').select('id,customer_name,customer_phone,party_size,notes,status,created_at').eq('cafe_id',cafeId).eq('branch_id',branchId).order('created_at',{ascending:true}).limit(100)
    ])
    setLoading(false)
    if (reservationResult.error || waitlistResult.error) { setMessage((reservationResult.error || waitlistResult.error)?.message || 'Could not load requests.'); return }
    setReservations((reservationResult.data || []) as Reservation[])
    setWaitlist((waitlistResult.data || []) as WaitlistEntry[])
  }, [cafeId, branchId])

  useEffect(() => {
    void refresh()
    const timer = window.setInterval(() => void refresh(), 20000)
    return () => window.clearInterval(timer)
  }, [refresh])

  async function updateStatus(table: 'reservation_requests' | 'waitlist_entries', id: string, status: string) {
    if (!supabase) return
    setMessage('')
    const { error } = await supabase.from(table).update({ status, updated_at: new Date().toISOString() }).eq('id',id).eq('cafe_id',cafeId).eq('branch_id',branchId)
    if (error) { setMessage(error.message); return }
    setMessage('Request updated.')
    await refresh()
  }

  const bookingUrl = cafeSlug
    ? window.location.origin + import.meta.env.BASE_URL + '?reserve=' + encodeURIComponent(cafeSlug) + (branchId ? '&branch=' + encodeURIComponent(branchId) : '')
    : ''
  const publicSiteUrl = cafeSlug
    ? window.location.origin + import.meta.env.BASE_URL + '?cafe=' + encodeURIComponent(cafeSlug) + (branchId ? '&branch=' + encodeURIComponent(branchId) : '')
    : ''
  async function copyBookingUrl() {
    if (!bookingUrl) { setMessage('This restaurant does not have a public web address yet.'); return }
    try {
      await navigator.clipboard.writeText(bookingUrl)
      setMessage('Booking link copied. Share it with your guests.')
    } catch { setMessage('Clipboard access is unavailable. Copy this link: ' + bookingUrl) }
  }

  return <div style={{ display: 'grid', gap: 13, marginTop: 18 }}>
    <section style={{ ...card, background: 'linear-gradient(135deg,#ecfdf5,#fff 64%,#fffbeb)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#047857', fontWeight: 900, fontSize: 10, letterSpacing: 1.2 }}><CalendarDays size={15}/> RIVANTOQ GUEST BOOKINGS</div>
      <h3 style={{ margin: '7px 0 4px', fontSize: 18 }}>Reservations & walk-in waitlist</h3>
      <p style={muted}>Share this branch-specific link so guests can submit a request. Confirm reservations manually after checking real table availability.</p>
      <button type="button" className="btn" onClick={() => void copyBookingUrl()} disabled={!bookingUrl}><Copy size={14}/> Copy public booking link</button>
      <button type="button" className="outline-btn" style={{width:'auto'}} onClick={async()=>{if(!publicSiteUrl)return;try{await navigator.clipboard.writeText(publicSiteUrl);setMessage('Public restaurant website link copied.')}catch{setMessage('Copy this restaurant website link: '+publicSiteUrl)}}} disabled={!publicSiteUrl}><Copy size={14}/> Copy restaurant website link</button>
      {bookingUrl && <p style={{ ...muted, overflowWrap: 'anywhere', marginBottom: 0 }}>Booking: {bookingUrl}</p>}{publicSiteUrl&&<p style={{...muted,overflowWrap:'anywhere',margin:0}}>Website: {publicSiteUrl}</p>}
    </section>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <button type="button" className={view==='reservations'?'btn':'outline-btn'} style={{ width: 'auto' }} onClick={() => setView('reservations')}><CalendarDays size={15}/> Reservation requests ({reservations.length})</button>
      <button type="button" className={view==='waitlist'?'btn':'outline-btn'} style={{ width: 'auto' }} onClick={() => setView('waitlist')}><Clock3 size={15}/> Waitlist ({waitlist.length})</button>
      <button type="button" className="outline-btn" style={{ width: 'auto' }} onClick={() => void refresh()} disabled={loading}>Refresh</button>
    </div>
    {message && <p role="status" style={{ ...muted, padding: 10, background: '#f5f5f4', borderRadius: 9 }}>{message}</p>}
    {view === 'reservations' ? <div style={{ display: 'grid', gap: 9 }}>
      {reservations.map(item => <article key={item.id} style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}><b>{item.customer_name} · {item.party_size} {item.party_size===1?'guest':'guests'}</b><span style={{ color: item.status==='confirmed'?'#047857':'#92400e', fontSize: 10, fontWeight: 800 }}>{item.status.replace('_',' ').toUpperCase()}</span></div>
        <p style={{ ...muted, margin: '6px 0' }}><Clock3 size={12} style={{ display: 'inline', verticalAlign: 'middle' }}/> {moneylessDate(item.starts_at)} · <a href={'tel:'+item.customer_phone} style={{ color: '#047857' }}>{item.customer_phone}</a></p>
        {item.notes && <p style={{ ...muted, margin: '5px 0' }}>{item.notes}</p>}
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginTop: 9 }}>
          {item.status==='pending' && <button className="btn" style={{ width: 'auto' }} onClick={() => void updateStatus('reservation_requests',item.id,'confirmed')}>Confirm</button>}
          {item.status==='confirmed' && <button className="btn" style={{ width: 'auto' }} onClick={() => void updateStatus('reservation_requests',item.id,'arrived')}>Mark arrived</button>}
          {item.status==='arrived' && <button className="btn" style={{ width: 'auto' }} onClick={() => void updateStatus('reservation_requests',item.id,'completed')}>Complete</button>}
          {['pending','confirmed'].includes(item.status) && <button className="outline-btn" style={{ width: 'auto' }} onClick={() => void updateStatus('reservation_requests',item.id,'cancelled')}><XCircle size={14}/> Cancel</button>}
          {!['cancelled','completed','no_show'].includes(item.status) && <button className="outline-btn" style={{ width: 'auto' }} onClick={() => void updateStatus('reservation_requests',item.id,'no_show')}>No show</button>}
        </div>
      </article>)}
      {!reservations.length && <p style={{ ...muted, padding: 20, textAlign: 'center' }}>No reservation requests for this branch yet.</p>}
    </div> : <div style={{ display: 'grid', gap: 9 }}>
      {waitlist.map((item,index) => <article key={item.id} style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}><b>#{index+1} · {item.customer_name} · {item.party_size} {item.party_size===1?'guest':'guests'}</b><span style={{ color: item.status==='seated'?'#047857':'#92400e', fontSize: 10, fontWeight: 800 }}>{item.status.toUpperCase()}</span></div>
        <p style={{ ...muted, margin: '6px 0' }}><Clock3 size={12} style={{ display: 'inline', verticalAlign: 'middle' }}/> Joined {moneylessDate(item.created_at)} · <a href={'tel:'+item.customer_phone} style={{ color: '#047857' }}>{item.customer_phone}</a></p>
        {item.notes && <p style={{ ...muted, margin: '5px 0' }}>{item.notes}</p>}
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginTop: 9 }}>
          {item.status==='waiting' && <button className="btn" style={{ width: 'auto' }} onClick={() => void updateStatus('waitlist_entries',item.id,'notified')}>Notify guest</button>}
          {['waiting','notified'].includes(item.status) && <button className="btn" style={{ width: 'auto' }} onClick={() => void updateStatus('waitlist_entries',item.id,'seated')}>Mark seated</button>}
          {!['seated','cancelled','no_show'].includes(item.status) && <button className="outline-btn" style={{ width: 'auto' }} onClick={() => void updateStatus('waitlist_entries',item.id,'cancelled')}>Remove</button>}
          {!['seated','cancelled','no_show'].includes(item.status) && <button className="outline-btn" style={{ width: 'auto' }} onClick={() => void updateStatus('waitlist_entries',item.id,'no_show')}>No show</button>}
        </div>
      </article>)}
      {!waitlist.length && <p style={{ ...muted, padding: 20, textAlign: 'center' }}>The waitlist is empty for this branch.</p>}
    </div>}
    <p style={muted}>This workspace refreshes every 20 seconds. Guest notifications are not sent automatically; staff should contact guests using the number supplied.</p>
  </div>
}
