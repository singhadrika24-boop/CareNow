import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useCareNow } from '../../store/useCareNow';
import type { NoteKind } from '../../domain/types';
import { addNote } from '../../engine/actions';
import { isVague } from '../../engine/handover';

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

function getRecognition(): (new () => SpeechRecognitionLike) | null {
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as (new () => SpeechRecognitionLike) | null;
}

/** Add a nurse note by typing or speaking. Vague phrases are flagged before saving. */
export default function SpeechNote({ patientId, authorId }: { patientId: string; authorId: string }) {
  const act = useCareNow((s) => s.act);
  const session = useCareNow((s) => s.session);
  const [text, setText] = useState('');
  const [kind, setKind] = useState<NoteKind>('soft');
  const [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState('');
  const rec = useRef<SpeechRecognitionLike | null>(null);
  const Recognition = getRecognition();

  useEffect(() => () => rec.current?.stop(), []);

  function toggleSpeech() {
    if (!Recognition) return;
    if (listening) {
      rec.current?.stop();
      return;
    }
    const r = new Recognition();
    r.lang = 'en-IN';
    r.interimResults = false;
    r.continuous = false;
    r.onresult = (e) => {
      const said = Array.from(e.results).map((res) => res[0].transcript).join(' ');
      setText((t) => (t ? `${t} ${said}` : said));
    };
    r.onerror = (e) => setSpeechError(e.error === 'network' ? 'Speech service unreachable (it needs internet in most browsers). Please type instead.' : `Speech input stopped: ${e.error}`);
    r.onend = () => setListening(false);
    rec.current = r;
    setSpeechError('');
    setListening(true);
    r.start();
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    act((d) => addNote(d, { patientId, authorId, kind, text: text.trim() }, session?.name ?? 'Nurse'), 'Note added to the handover.');
    setText('');
  }

  const vague = text.trim().length > 0 && isVague(text);
  return (
    <form className="stack" onSubmit={submit} style={{ gap: 8 }}>
      <div className="row wrap">
        <label htmlFor={`note-${patientId}`} className="small" style={{ fontWeight: 600 }}>Add an observation</label>
        <select className="select" style={{ width: 'auto', minHeight: 32, padding: '4px 8px', fontSize: 13 }} value={kind} onChange={(e) => setKind(e.target.value as NoteKind)} aria-label="Note type">
          <option value="soft">Soft observation (“something seems different”)</option>
          <option value="family">Family / communication</option>
          <option value="clinical">Clinical note</option>
        </select>
      </div>
      <div className="row" style={{ alignItems: 'stretch' }}>
        <textarea id={`note-${patientId}`} className="textarea" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type, or press the microphone and speak" />
        <button type="button" className={`btn ${listening ? 'btn-danger' : 'btn-secondary'}`} onClick={toggleSpeech} disabled={!Recognition} title={Recognition ? 'Speak a note' : 'Speech input is not supported in this browser'} aria-label={listening ? 'Stop listening' : 'Start speech input'}>
          {listening ? <MicOff size={18} /> : <Mic size={18} />}
        </button>
      </div>
      {vague && <p className="xs" style={{ color: 'var(--amber-700)' }}>This sounds vague. Add what to watch, how often, and when to escalate (for example: “check MAP every 15 min; call doctor if below 65”).</p>}
      {speechError && <p className="error-text">{speechError}</p>}
      {!Recognition && <p className="hint">Speech input needs a browser with the Web Speech API (e.g. Chrome or Edge). Typing always works offline.</p>}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="submit" className="btn btn-primary btn-sm" disabled={!text.trim()}>Save note</button>
      </div>
    </form>
  );
}
