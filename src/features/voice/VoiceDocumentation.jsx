import { Mic, Pause, Play, Square, Save, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, http, loadProtectedFile } from '../../services/api.js';
import { clinicToday, errorMessage, formatWhen } from '../../utils/format.js';
import { Badge, Button, Field, TextArea, TextInput, useToast } from '../../components/common/ui.jsx';
import { createTranscriptionProvider } from './transcription/createTranscriptionProvider.js';

function formatDuration(ms) {
  const total = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function recoveryKey(submissionId) {
  return `cpms-voice-draft:${submissionId}`;
}

export default function VoiceDocumentation({
  submissionId,
  canEdit,
  canDelete = false,
  recordings: initialRecordings = [],
  remarks = [],
  onChanged,
  onLocalChange,
}) {
  const toast = useToast();
  const [recordings, setRecordings] = useState(initialRecordings);
  const [status, setStatus] = useState('idle');
  const [providerName, setProviderName] = useState('');
  const [transcriptStatus, setTranscriptStatus] = useState('idle');
  const [durationMs, setDurationMs] = useState(0);
  const [livePartial, setLivePartial] = useState('');
  const [transcript, setTranscript] = useState('');
  const [recordingId, setRecordingId] = useState('');
  const [clientSessionId, setClientSessionId] = useState('');
  const [playbackUrl, setPlaybackUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [recordedOn, setRecordedOn] = useState(clinicToday());
  const [editingId, setEditingId] = useState('');
  const [editText, setEditText] = useState('');
  const [editDate, setEditDate] = useState(clinicToday());

  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const chunksRef = useRef([]);
  const providerRef = useRef(null);
  const startedAtRef = useRef(0);
  const accumulatedRef = useRef(0);
  const timerRef = useRef(null);
  const autosaveRef = useRef(null);
  const recordingIdRef = useRef('');
  const changeVersionRef = useRef(0);
  const [editingRemarkId, setEditingRemarkId] = useState('');
  const [editingRemarkText, setEditingRemarkText] = useState('');

  function storeRecordings(update) {
    changeVersionRef.current += 1;
    setRecordings(update);
    onLocalChange?.((current) => ({
      ...current,
      voiceRecordings: typeof update === 'function' ? update(current.voiceRecordings || []) : update,
    }));
  }

  function storeRemarks(update) {
    onLocalChange?.((current) => ({ ...current, remarks: update(current.remarks || []) }));
  }

  useEffect(() => {
    setRecordings(initialRecordings || []);
  }, [initialRecordings]);

  useEffect(() => {
    recordingIdRef.current = recordingId;
  }, [recordingId]);

  useEffect(() => {
    let active = true;
    const timer = setInterval(async () => {
      if (status === 'recording' || status === 'paused') return;
      if (document.visibilityState === 'hidden') return;
      const version = changeVersionRef.current;
      try {
        const list = await api.get(`/submissions/${submissionId}/voice-recordings`);
        if (active && version === changeVersionRef.current) setRecordings(list.data || []);
      } catch {
        // keep current list during transient network issues
      }
    }, 30_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [submissionId, status]);

  const groupedRecordings = useMemo(() => {
    const groups = new Map();
    for (const item of recordings || []) {
      if ((status === 'recording' || status === 'paused') && String(item.id) === String(recordingId)) continue;
      const day = item.recordedOn || (item.createdAt ? String(item.createdAt).slice(0, 10) : 'Undated');
      if (!groups.has(day)) groups.set(day, []);
      groups.get(day).push(item);
    }
    return [...groups.entries()].sort((a, b) => String(b[0]).localeCompare(String(a[0])));
  }, [recordings, recordingId, status]);

  useEffect(() => {
    const raw = localStorage.getItem(recoveryKey(submissionId));
    if (!raw) return;
    try {
      const draft = JSON.parse(raw);
      if (draft?.transcript) setTranscript(draft.transcript);
      if (draft?.recordingId) setRecordingId(draft.recordingId);
      if (draft?.clientSessionId) setClientSessionId(draft.clientSessionId);
      if (draft?.durationMs) setDurationMs(draft.durationMs);
    } catch {
      // ignore corrupt drafts
    }
  }, [submissionId]);

  useEffect(() => () => {
    clearInterval(timerRef.current);
    clearInterval(autosaveRef.current);
    stopMediaTracks();
    providerRef.current?.disconnect?.();
    if (playbackUrl) URL.revokeObjectURL(playbackUrl);
  }, [playbackUrl]);

  function persistLocalDraft(next = {}) {
    const payload = {
      recordingId: next.recordingId ?? recordingIdRef.current,
      clientSessionId: next.clientSessionId ?? clientSessionId,
      transcript: next.transcript ?? transcript,
      durationMs: next.durationMs ?? durationMs,
      updatedAt: Date.now(),
    };
    localStorage.setItem(recoveryKey(submissionId), JSON.stringify(payload));
  }

  function stopMediaTracks() {
    mediaStreamRef.current?.getTracks?.().forEach((track) => track.stop());
    mediaStreamRef.current = null;
  }

  function resetComposer() {
    setRecordingId('');
    recordingIdRef.current = '';
    setClientSessionId('');
    setTranscript('');
    setLivePartial('');
    setDurationMs(0);
    setStatus('idle');
    localStorage.removeItem(recoveryKey(submissionId));
  }

  function startTimers() {
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      if (!startedAtRef.current) return;
      setDurationMs(accumulatedRef.current + (Date.now() - startedAtRef.current));
    }, 250);
    clearInterval(autosaveRef.current);
    autosaveRef.current = setInterval(() => {
      autosaveDraft().catch(() => {});
    }, 8_000);
  }

  async function createRealtimeSession() {
    const body = await api.post('/voice/realtime-session');
    return body.data;
  }

  async function ensureProvider() {
    if (providerRef.current) return providerRef.current;
    const provider = await createTranscriptionProvider({
      createRealtimeSession,
      onPartial: (text) => setLivePartial(text),
      onFinal: (text) => {
        setTranscript((current) => {
          const next = `${current}${current && !current.endsWith(' ') ? ' ' : ''}${text}`.trim();
          persistLocalDraft({ transcript: next });
          return next;
        });
        setLivePartial('');
      },
      onStatus: (value) => setTranscriptStatus(value),
      onError: (error) => toast.error(errorMessage(error) || 'Transcription issue'),
    });
    providerRef.current = provider;
    setProviderName(provider.name);
    return provider;
  }

  async function autosaveDraft() {
    const id = recordingIdRef.current;
    if (!id || !canEdit) return;
    const elapsed = startedAtRef.current
      ? accumulatedRef.current + (Date.now() - startedAtRef.current)
      : accumulatedRef.current || durationMs;
    await api.patch(`/voice-recordings/${id}`, {
      status: status === 'paused' ? 'paused' : status === 'recording' ? 'recording' : undefined,
      durationMs: elapsed,
      transcriptDraft: `${transcript}${livePartial ? ` ${livePartial}` : ''}`.trim(),
      transcriptionProvider: providerName || undefined,
    });
    persistLocalDraft({ durationMs: elapsed });
  }

  async function startRecording() {
    if (!canEdit || busy) return;
    setBusy(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = async (event) => {
        if (!event.data?.size) return;
        chunksRef.current.push(event.data);
        const id = recordingIdRef.current;
        if (!id) return;
        try {
          const form = new FormData();
          form.append('audio', event.data, `chunk-${Date.now()}.webm`);
          form.append('asChunk', 'true');
          form.append('chunkIndex', String(chunksRef.current.length - 1));
          form.append('durationMs', String(accumulatedRef.current + (Date.now() - (startedAtRef.current || Date.now()))));
          await http.post(`/voice-recordings/${id}/audio`, form);
        } catch {
          // Keep local chunks; final upload recovers on stop
        }
      };

      const sessionId = clientSessionId || (crypto.randomUUID?.() || `voice-${Date.now()}`);
      setClientSessionId(sessionId);
      const created = await api.post(`/submissions/${submissionId}/voice-recordings`, {
        clientSessionId: sessionId,
        mimeType: recorder.mimeType || 'audio/webm',
        status: 'recording',
        transcriptionProvider: providerName || '',
        recordedOn: recordedOn || clinicToday(),
      });
      setRecordingId(created.data.id);
      recordingIdRef.current = created.data.id;
      persistLocalDraft({ recordingId: created.data.id, clientSessionId: sessionId });

      let provider;
      try {
        provider = await ensureProvider();
        await provider.start();
      } catch (error) {
        toast.error(errorMessage(error) || 'Live transcription unavailable — audio will still be saved.');
      }

      recorder.start(10_000);
      accumulatedRef.current = 0;
      startedAtRef.current = Date.now();
      setDurationMs(0);
      setStatus('recording');
      startTimers();
      toast.success('Recording started');
    } catch (error) {
      stopMediaTracks();
      toast.error(errorMessage(error) || 'Microphone access failed');
      setStatus('idle');
    } finally {
      setBusy(false);
    }
  }

  async function pauseRecording() {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state !== 'recording') return;
    recorder.pause();
    if (startedAtRef.current) {
      accumulatedRef.current += Date.now() - startedAtRef.current;
      startedAtRef.current = 0;
    }
    setDurationMs(accumulatedRef.current);
    setStatus('paused');
    await providerRef.current?.pause?.();
    await autosaveDraft();
  }

  async function resumeRecording() {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state !== 'paused') return;
    recorder.resume();
    startedAtRef.current = Date.now();
    setStatus('recording');
    await providerRef.current?.resume?.();
    startTimers();
  }

  async function discardRecording() {
    if (!canEdit || busy) return;
    setBusy(true);
    clearInterval(timerRef.current);
    clearInterval(autosaveRef.current);
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      await new Promise((resolve) => {
        recorder.onstop = resolve;
        try { recorder.stop(); } catch { resolve(); }
      });
    }
    stopMediaTracks();
    try {
      await providerRef.current?.stop?.();
      await providerRef.current?.disconnect?.();
    } catch {
      // The local draft is still cleared if transcription cannot stop cleanly.
    }
    providerRef.current = null;

    const id = recordingIdRef.current;
    try {
      if (id) {
        await api.delete(`/voice-recordings/${id}`);
        storeRecordings((current) => (current || []).filter((entry) => String(entry.id) !== String(id)));
      }
      resetComposer();
      toast.success('Remark discarded');
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not discard this remark');
    } finally {
      mediaRecorderRef.current = null;
      chunksRef.current = [];
      accumulatedRef.current = 0;
      startedAtRef.current = 0;
      setBusy(false);
    }
  }

  async function stopRecording() {
    const recorder = mediaRecorderRef.current;
    if (!recorder || status === 'idle') return;
    setBusy(true);
    clearInterval(timerRef.current);
    clearInterval(autosaveRef.current);
    if (startedAtRef.current) {
      accumulatedRef.current += Date.now() - startedAtRef.current;
      startedAtRef.current = 0;
    }
    const finalDuration = accumulatedRef.current;
    setDurationMs(finalDuration);

    await new Promise((resolve) => {
      recorder.onstop = resolve;
      try { recorder.stop(); } catch { resolve(); }
    });
    stopMediaTracks();
    await providerRef.current?.stop?.();
    await providerRef.current?.disconnect?.();
    providerRef.current = null;

    try {
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
      const id = recordingIdRef.current;
      if (id && blob.size) {
        const form = new FormData();
        form.append('audio', blob, `consultation-${submissionId}.webm`);
        form.append('durationMs', String(finalDuration));
        await http.post(`/voice-recordings/${id}/audio`, form);
        await api.patch(`/voice-recordings/${id}`, {
          status: 'ready',
          durationMs: finalDuration,
          recordedOn: recordedOn || clinicToday(),
          transcriptDraft: transcript,
          transcript,
          finalizeTranscript: true,
          transcriptionProvider: providerName || undefined,
        });
      }
      resetComposer();
      toast.success('Clinical remark saved');
      onChanged?.();
      const list = await api.get(`/submissions/${submissionId}/voice-recordings`);
      storeRecordings(list.data || []);
    } catch (error) {
      setStatus('failed');
      toast.error(errorMessage(error) || 'Could not save clinical remark');
      persistLocalDraft({ durationMs: finalDuration, transcript });
    } finally {
      mediaRecorderRef.current = null;
      chunksRef.current = [];
      setBusy(false);
    }
  }

  function beginEdit(item) {
    if (!item?.canEdit) return;
    if (status === 'recording' || status === 'paused') {
      toast.error('Stop the current recording before editing another remark');
      return;
    }
    setEditingId(item.id);
    setEditText(item.transcript || item.transcriptDraft || '');
    setEditDate(item.recordedOn || clinicToday());
  }

  async function saveExistingRemark(item) {
    if (!item?.canEdit || !editText.trim()) {
      toast.error('Enter the clinical remark text before saving');
      return;
    }
    try {
      setBusy(true);
      const text = editText.trim();
      const body = await api.patch(`/voice-recordings/${item.id}`, {
        transcript: text,
        transcriptDraft: text,
        recordedOn: editDate || clinicToday(),
        finalizeTranscript: true,
      });
      const saved = body.data || { ...item, transcript: text, transcriptDraft: text, recordedOn: editDate || clinicToday() };
      storeRecordings((current) => (current || []).map((entry) => (String(entry.id) === String(item.id) ? saved : entry)));
      if (String(recordingIdRef.current) === String(item.id)) {
        setTranscript(saved.transcript || text);
        persistLocalDraft({ transcript: saved.transcript || text });
      }
      setEditingId('');
      setEditText('');
      toast.success('Clinical remark updated');
      onChanged?.();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function saveTranscriptEdits() {
    if (!recordingId) {
      if (!canEdit) return;
      try {
        setBusy(true);
        const sessionId = crypto.randomUUID?.() || `voice-text-${Date.now()}`;
        const created = await api.post(`/submissions/${submissionId}/voice-recordings`, {
          clientSessionId: sessionId,
          mimeType: 'text/plain',
          status: 'ready',
          recordedOn: recordedOn || clinicToday(),
          transcriptDraft: transcript,
        });
        setRecordingId(created.data.id);
        recordingIdRef.current = created.data.id;
        await api.patch(`/voice-recordings/${created.data.id}`, {
          transcript,
          transcriptDraft: transcript,
          recordedOn: recordedOn || clinicToday(),
          status: 'ready',
          finalizeTranscript: true,
        });
        resetComposer();
        toast.success('Clinical remark saved');
        onChanged?.();
        const list = await api.get(`/submissions/${submissionId}/voice-recordings`);
        storeRecordings(list.data || []);
      } catch (error) {
        toast.error(errorMessage(error));
      } finally {
        setBusy(false);
      }
      return;
    }
    try {
      await api.patch(`/voice-recordings/${recordingId}`, {
        transcript,
        transcriptDraft: transcript,
        recordedOn: recordedOn || clinicToday(),
        finalizeTranscript: true,
      });
      resetComposer();
      toast.success('Clinical remark saved');
      onChanged?.();
      const list = await api.get(`/submissions/${submissionId}/voice-recordings`);
      storeRecordings(list.data || []);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  function clearCurrentRemark(item) {
    if (String(recordingIdRef.current) !== String(item.id)) return;
    setRecordingId('');
    recordingIdRef.current = '';
    setClientSessionId('');
    setTranscript('');
    setLivePartial('');
    localStorage.removeItem(recoveryKey(submissionId));
  }

  async function deleteRecording(item) {
    if (!(item.canDelete ?? canDelete)) return;
    changeVersionRef.current += 1;
    setRecordings((current) => (current || []).filter((entry) => String(entry.id) !== String(item.id)));
    try {
      await api.delete(`/voice-recordings/${item.id}`);
      storeRecordings((current) => (current || []).filter((entry) => String(entry.id) !== String(item.id)));
      clearCurrentRemark(item);
      if (String(editingId) === String(item.id)) {
        setEditingId('');
        setEditText('');
      }
      toast.success('Clinical remark deleted');
      onChanged?.();
    } catch (error) {
      changeVersionRef.current += 1;
      setRecordings((current) => ((current || []).some((entry) => String(entry.id) === String(item.id)) ? current : [item, ...(current || [])]));
      toast.error(errorMessage(error) || 'Could not delete clinical remark');
    }
  }

  async function deleteDoctorRemark(item) {
    if (!(item.canDelete ?? canDelete)) return;
    try {
      await api.delete(`/remarks/${item.id}`);
      storeRemarks((current) => current.filter((entry) => String(entry.id) !== String(item.id)));
      toast.success('Clinical remark deleted');
      onChanged?.();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not delete clinical remark');
    }
  }

  async function saveDoctorRemark(item) {
    if (!item.canEdit) return;
    if (editingRemarkText.trim().length < 2) {
      toast.error('Enter at least 2 characters for the clinical remark');
      return;
    }
    try {
      setBusy(true);
      const body = await api.post(`/remarks/${item.id}/versions`, {
        categories: item.categories,
        notes: editingRemarkText.trim(),
      });
      storeRemarks((current) => current.map((entry) => (String(entry.id) === String(item.id) ? body.data : entry)));
      setEditingRemarkId('');
      setEditingRemarkText('');
      toast.success('Clinical remark updated');
      onChanged?.();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function playRecording(item) {
    try {
      if (playbackUrl) URL.revokeObjectURL(playbackUrl);
      const file = await loadProtectedFile(`/voice-recordings/${item.id}/audio`, {
        mimeType: item.mimeType,
        filename: `${item.patientCode || 'voice'}.webm`,
      });
      setPlaybackUrl(file.url);
    } catch (error) {
      toast.error(errorMessage(error) || 'Playback failed');
    }
  }

  const statusTone = status === 'recording' ? 'rose' : status === 'paused' ? 'amber' : status === 'failed' ? 'rose' : 'slate';

  return (
    <section className="space-y-4">
      <div className="card space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-ink-900">Clinical remarks</h2>
            <p className="mt-1 text-sm font-bold text-slate-600">
              {canEdit
                ? 'Record consultation audio with live transcription, or type a remark. Remarks are saved and listed by clinical date.'
                : 'Remarks added for this visit. Shown to doctors, admins, and clinic managers.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone={statusTone}>{status}</Badge>
            {providerName && <Badge tone="teal">{providerName}</Badge>}
            <Badge tone="slate">{formatDuration(durationMs)}</Badge>
          </div>
        </div>

        {canEdit ? (
          <>
            <Field label="Clinical date">
              <TextInput
                type="date"
                value={recordedOn}
                onChange={(event) => setRecordedOn(event.target.value || clinicToday())}
                disabled={status === 'recording' || status === 'paused'}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              {status === 'idle' || status === 'failed' ? (
                <Button disabled={busy} onClick={startRecording}><Mic size={18} /> Start recording</Button>
              ) : null}
              {status === 'recording' ? (
                <Button variant="secondary" onClick={pauseRecording}><Pause size={18} /> Pause</Button>
              ) : null}
              {status === 'paused' ? (
                <Button onClick={resumeRecording}><Play size={18} /> Resume</Button>
              ) : null}
              {status === 'recording' || status === 'paused' ? (
                <Button variant="danger" onClick={stopRecording} disabled={busy}><Square size={18} /> Stop & save</Button>
              ) : null}
              {(status === 'recording' || status === 'paused' || recordingId || transcript.trim()) ? (
                <Button variant="secondary" onClick={discardRecording} disabled={busy}><Trash2 size={18} /> Discard</Button>
              ) : null}
            </div>
          </>
        ) : (
          <p className="text-sm font-bold text-slate-600">Only the person who wrote a remark can edit it. You can review remarks below.</p>
        )}

        {canEdit && (
          <>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
              Live transcription {transcriptStatus}{providerName ? ` · ${providerName}` : ''}
            </p>
            <Field label="Clinical remark transcript">
              <TextArea
                rows={8}
                value={`${transcript}${livePartial ? `${transcript ? ' ' : ''}${livePartial}` : ''}`}
                onChange={(event) => {
                  setLivePartial('');
                  setTranscript(event.target.value);
                  persistLocalDraft({ transcript: event.target.value });
                }}
                placeholder="Live transcript appears here as you speak. Edit before saving if needed."
              />
            </Field>
            <Button variant="secondary" onClick={saveTranscriptEdits} disabled={busy || !transcript.trim()}>
              <Save size={18} /> Save clinical remark
            </Button>
          </>
        )}
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-bold text-white">Saved clinical remarks</h2>
        {groupedRecordings.map(([day, items]) => (
          <div key={day} className="space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wide text-white">{day}</h3>
            {items.map((item) => (
              <article key={item.id} className={`card space-y-3 p-5 ${recordingId === item.id ? 'ring-2 ring-brand-600' : ''}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Remark given by</p>
                    <h3 className="font-bold text-ink-900">{item.doctorName || 'Staff'}</h3>
                    <p className="text-sm font-bold text-slate-500">
                      {item.recordedOn || day} · {formatDuration(item.durationMs)} · {item.status} · {formatWhen(item.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {item.hasAudio && (
                      <Button size="sm" variant="secondary" onClick={() => playRecording(item)}>
                        <Play size={16} /> Play
                      </Button>
                    )}
                    {item.canEdit && editingId !== item.id && (
                      <Button size="sm" variant="secondary" onClick={() => beginEdit(item)}>
                        Edit
                      </Button>
                    )}
                    {(item.canDelete ?? canDelete) && (
                      <Button size="sm" variant="danger" onClick={() => deleteRecording(item)}>
                        <Trash2 size={16} /> Delete
                      </Button>
                    )}
                  </div>
                </div>
                {editingId === item.id ? (
                  <div className="space-y-3">
                    <Field label="Clinical date">
                      <TextInput type="date" value={editDate} onChange={(event) => setEditDate(event.target.value || clinicToday())} />
                    </Field>
                    <Field label="Clinical remark">
                      <TextArea rows={6} value={editText} onChange={(event) => setEditText(event.target.value)} />
                    </Field>
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={() => saveExistingRemark(item)} disabled={busy || !editText.trim()}>
                        <Save size={16} /> Save changes
                      </Button>
                      <Button variant="secondary" onClick={() => { setEditingId(''); setEditText(''); }} disabled={busy}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  (item.transcript || item.transcriptDraft) && (
                    <p className="whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-ink-900">
                      {item.transcript || item.transcriptDraft}
                    </p>
                  )
                )}
              </article>
            ))}
          </div>
        ))}
        {!recordings?.length && !remarks?.length && status === 'idle' && (
          <p className="card p-5 text-base font-bold text-slate-600">No clinical remarks for this visit yet.</p>
        )}
      </div>

      {remarks?.length > 0 && (
        <div className="space-y-3">
          {remarks.map((item) => {
            const current = (item.versions || []).find((version) => version.versionNumber === item.currentVersion) || item.versions?.[0];
            return (
              <article key={item.id} className="card space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Remark given by</p>
                    <h3 className="font-bold text-ink-900">{item.doctorName || 'Staff'}</h3>
                    <p className="text-sm font-bold text-slate-500">{formatWhen(item.createdAt)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {item.canEdit && editingRemarkId !== item.id && (
                      <Button size="sm" variant="secondary" onClick={() => {
                        setEditingRemarkId(item.id);
                        setEditingRemarkText(current?.notes || '');
                      }}>
                        Edit
                      </Button>
                    )}
                    {(item.canDelete ?? canDelete) && (
                      <Button size="sm" variant="danger" onClick={() => deleteDoctorRemark(item)}>
                        <Trash2 size={16} /> Delete
                      </Button>
                    )}
                  </div>
                </div>
                {editingRemarkId === item.id ? (
                  <div className="space-y-3">
                    <Field label="Clinical remark">
                      <TextArea rows={5} value={editingRemarkText} onChange={(event) => setEditingRemarkText(event.target.value)} />
                    </Field>
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={() => saveDoctorRemark(item)} disabled={busy || editingRemarkText.trim().length < 2}>
                        <Save size={16} /> Save changes
                      </Button>
                      <Button variant="secondary" onClick={() => { setEditingRemarkId(''); setEditingRemarkText(''); }} disabled={busy}>Cancel</Button>
                    </div>
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-ink-900">{current?.notes || '—'}</p>
                )}
              </article>
            );
          })}
        </div>
      )}

      {playbackUrl && (
        <div className="card p-4">
          <audio controls autoPlay src={playbackUrl} className="w-full" />
        </div>
      )}
    </section>
  );
}
