"use client";

import { useEffect, useId, useRef, useState, type Ref } from "react";
import { Button } from "@/shared/ui/Button";
import styles from "./feedback.module.css";

export type Sentiment = "GOOD" | "REGULAR" | "BAD";
export type FeedbackDraft = { sentiment: Sentiment; reasons: string[]; comment: string };
export type FeedbackResult = "submitted" | "duplicate" | "ineligible" | "uncertain";
export type ReasonCatalog = Record<Sentiment, ReadonlyArray<{ code: string; label: string }>>;
const MAX_G5_COMMENT_LENGTH = 1000;

function reasonPrefix(reasons: string[]) {
  return reasons.length ? `Motivos: [${reasons.join(", ")}] - ` : "";
}

export function PostDeliveryInvitation({ onEvaluate, onDismiss, dismissible = true, actionLabel = "Evaluar entrega", compact = false, actionRef }: {
  onEvaluate(): void; onDismiss(): void; dismissible?: boolean; actionLabel?: string; compact?: boolean; actionRef?: Ref<HTMLButtonElement>;
}) {
  const headingId = useId();
  return <section className={compact ? `${styles.invitation} ${styles.invitationCompact}` : styles.invitation} aria-labelledby={headingId}>
    <div>{!compact && <span className={styles.eyebrow}>TU OPINIÓN CUENTA</span>}<h2 id={headingId}>¿Cómo fue la entrega de tu pedido?</h2>
      {!compact && <p>Cuéntanos qué salió bien y qué podemos mejorar.</p>}</div>
    <div className={styles.actions}><Button ref={actionRef} onClick={onEvaluate}>{actionLabel}</Button>{dismissible && <Button variant="tertiary" onClick={onDismiss}>Ahora no</Button>}</div>
  </section>;
}

export function usePostDeliveryFeedback(submit: (draft: FeedbackDraft, signal: AbortSignal) => Promise<FeedbackResult>) {
  const [sentiment, setSentiment] = useState<Sentiment>();
  const [reasons, setReasons] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [state, setState] = useState<"editing" | "sending" | Exclude<FeedbackResult, "uncertain">>("editing");
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const serializedPrefix = reasonPrefix(reasons);
  const commentLimit = Math.max(0, MAX_G5_COMMENT_LENGTH - serializedPrefix.length);
  useEffect(() => () => { request.current?.abort(); }, []);
  function changeSentiment(value: Sentiment) { setSentiment(value); setReasons([]); setError(""); }
  function changeReasons(value: string[]) { setReasons(value); setError(""); }
  function clear() { request.current?.abort(); request.current = null; setSentiment(undefined); setReasons([]); setComment(""); setError(""); setState("editing"); }
  async function send() {
    if (!sentiment || request.current) return;
    if (sentiment === "BAD" && reasons.length === 0) {
      setError("Elige al menos un motivo para enviar una evaluación mala.");
      return;
    }
    if (serializedPrefix.length + comment.length > MAX_G5_COMMENT_LENGTH) {
      setError("El comentario y los motivos no pueden superar los 1000 caracteres.");
      return;
    }
    const active = new AbortController(); request.current = active; setState("sending"); setError("");
    try {
      const result = await submit({ sentiment, reasons, comment }, active.signal);
      if (active.signal.aborted) return;
      if (result === "uncertain") {
        setState("editing");
        setError("Resultado por confirmar. Tu evaluación puede haberse registrado. Tus respuestas siguen aquí.");
      } else {
        setState(result);
        setComment("");
        setReasons([]);
      }
    }
    catch { if (!active.signal.aborted) { setState("editing"); setError("No pudimos confirmar el envío. Tus respuestas siguen aquí. Puedes intentarlo de nuevo cuando lo decidas."); } }
    finally { if (request.current === active) request.current = null; }
  }
  return { sentiment, reasons, comment, state, error, changeSentiment, setReasons: changeReasons, setComment, send, clear, commentLimit };
}

type FeedbackControls = {
  dismissible?: boolean;
  actionLabel?: string;
  compact?: boolean;
  actionRef?: Ref<HTMLButtonElement>;
  onDismiss?: () => void;
  acknowledgement?: { status: "pending" | "failed" | "ready"; retry(): void };
};

export function PostDeliveryFeedback({ orderId, eligible, identity, catalog, submit, ...controls }: {
  orderId: string; eligible: boolean; identity: string | null; catalog: ReasonCatalog;
  submit(draft: FeedbackDraft, signal: AbortSignal): Promise<FeedbackResult>;
} & FeedbackControls) {
  // Remount the private draft whenever the owner or order changes.
  return identity ? <FeedbackSession key={`${identity}:${orderId}`} orderId={orderId} eligible={eligible} catalog={catalog} submit={submit} {...controls} /> : null;
}

function FeedbackSession({ orderId, eligible, catalog, submit, dismissible = true, actionLabel, compact, actionRef, onDismiss, acknowledgement }: {
  orderId: string; eligible: boolean; catalog: ReasonCatalog; submit(draft: FeedbackDraft, signal: AbortSignal): Promise<FeedbackResult>;
} & FeedbackControls) {
  const form = usePostDeliveryFeedback(submit);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const countId = useId();
  const busy = form.state === "sending";
  const canSend = !acknowledgement || acknowledgement.status === "ready";
  useEffect(() => {
    if (open && eligible) { dialog.current?.showModal(); title.current?.focus(); }
    else dialog.current?.close();
  }, [open, eligible]);
  if (!eligible || hidden) return null;
  if (form.state === "submitted" || form.state === "duplicate") return <section className={styles.confirmation} role="status"><span aria-hidden="true">✓</span><h2>Gracias por compartir tu experiencia</h2><p>{form.state === "duplicate" ? "Esta entrega ya tenía una evaluación registrada." : "Tu evaluación fue registrada."}</p></section>;
  if (form.state === "ineligible") return <p role="status">Este pedido ya no está habilitado para evaluar. No registramos una evaluación nueva.</p>;
  function dismiss() {
    setHidden(true);
    setOpen(false);
    onDismiss?.();
  }
  return <>
    <PostDeliveryInvitation dismissible={dismissible} actionLabel={actionLabel} compact={compact} actionRef={actionRef} onEvaluate={() => setOpen(true)} onDismiss={dismiss} />
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); if (!busy) setOpen(false); }} onClose={() => setOpen(false)}>
      <form onSubmit={event => { event.preventDefault(); if (canSend) void form.send(); }}>
        <div className={styles.top}><span className={styles.eyebrow}>EVALUACIÓN POSTENTREGA</span><Button variant="tertiary" disabled={busy} aria-label="Cerrar evaluación" onClick={() => setOpen(false)}>×</Button></div>
        <h2 ref={title} tabIndex={-1} id={titleId}>¿Cómo fue tu entrega?</h2><p className={styles.muted}>Pedido {orderId}. Tu opinión nos ayuda a mejorar.</p>
        <fieldset disabled={busy} className={styles.fieldset}><legend>Elige una respuesta</legend><div className={styles.sentiments}>
          {([['GOOD', 'Bien', '☺'], ['REGULAR', 'Regular', '○'], ['BAD', 'Mal', '☹']] as const).map(([value, label, icon]) => <label key={value} className={`${styles.choice} ${form.sentiment === value ? styles.selected : ''}`}>
            <input type="radio" name="sentiment" value={value} checked={form.sentiment === value} onChange={() => form.changeSentiment(value)} /><span aria-hidden="true">{icon}</span>{label}</label>)}
        </div></fieldset>
        {form.sentiment && <fieldset disabled={busy} className={styles.fieldset}><legend>¿Qué destacarías? {form.sentiment === "BAD" ? <span className={styles.optional}>Obligatorio</span> : <span className={styles.optional}>Opcional</span>}</legend><div className={styles.reasons}>
          {catalog[form.sentiment].map(reason => <label key={reason.code}><input type="checkbox" checked={form.reasons.includes(reason.code)} onChange={event => form.setReasons(event.target.checked ? [...form.reasons, reason.code] : form.reasons.filter(code => code !== reason.code))} />{reason.label}</label>)}
          {form.sentiment === "BAD" && catalog.BAD.length === 0 && <p role="status" className={styles.muted}>Los motivos para esta evaluación aún no están configurados.</p>}
        </div></fieldset>}
        <label className={styles.comment}>¿Quieres contarnos algo más? <span className={styles.optional}>Opcional</span><textarea disabled={busy} value={form.comment} maxLength={form.commentLimit} rows={4} aria-describedby={countId} onChange={event => form.setComment(event.target.value)} /></label>
        <p id={countId} className={styles.counter}>{form.comment.length + (form.reasons.length ? reasonPrefix(form.reasons).length : 0)}/1000 caracteres</p>
        {form.sentiment === 'BAD' && <p className={styles.muted}>Esta evaluación no crea un reclamo automáticamente.</p>}
        {form.error && <p role="alert" className={styles.error}>{form.error}</p>}
        {acknowledgement?.status === "pending" && <p role="status">Verificando si puedes enviar tu evaluación…</p>}
        {acknowledgement?.status === "failed" && <div><p role="alert">No pudimos habilitar el envío.</p><Button type="button" variant="tertiary" onClick={acknowledgement.retry}>Reintentar habilitación</Button></div>}
        <div className={styles.actions}><Button type="submit" disabled={!canSend || !form.sentiment || busy || (form.sentiment === "BAD" && form.reasons.length === 0) || form.comment.length > form.commentLimit} loading={busy} loadingLabel="Enviando evaluación">{busy ? 'Enviando…' : 'Enviar evaluación'}</Button><Button type="button" variant="tertiary" disabled={busy} onClick={onDismiss && dismissible ? dismiss : () => setOpen(false)}>{dismissible ? "Ahora no" : "Cerrar"}</Button></div>
        <p className={styles.footnote}>Cerrar no envía respuestas ni registra un descarte permanente.</p>
      </form>
    </dialog>
  </>;
}
