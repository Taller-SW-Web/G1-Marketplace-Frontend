"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/shared/ui/Button";
import type { OrderLine } from "./types";
import {
  RETURN_REASONS, RETURN_STATE_HELP, RETURN_STATE_LABELS, RETURN_TYPES, ReturnsRequestError, readReturnDetail,
  readReturnsOverview, requestReturn, uploadReturnEvidence,
  type ReturnDetail, type ReturnReason, type ReturnSummary, type ReturnType, type ReturnsOverview, type UploadedEvidence,
} from "./returns-api";
import "./order-returns.css";

const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_EVIDENCE = 5;
const FILE_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

const dateOnly = (value: string) => new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Lima" }).format(new Date(value));
const dateTime = (value: string) => new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Lima" }).format(new Date(value));
const money = (amount: number, currency = "PEN") => new Intl.NumberFormat("es-PE", { style: "currency", currency }).format(amount);
const typeLabel = (type: ReturnType) => RETURN_TYPES.find((item) => item.value === type)?.label ?? type;
const reasonLabel = (reason: ReturnReason) => RETURN_REASONS.find((item) => item.value === reason)?.label ?? reason;
const tone = (state: ReturnSummary["state"]) =>
  state === "COMPLETADA" ? "done" : state === "RECHAZADA" ? "rejected" : state === "APROBADA" ? "approved" : "pending";

export function OrderReturns({ orderId, lines }: { orderId: string; lines: OrderLine[] | null | undefined }) {
  const [overview, setOverview] = useState<ReturnsOverview | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [notice, setNotice] = useState("");

  const refresh = useCallback(() => setReload((value) => value + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    readReturnsOverview(orderId, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      setOverview(data);
      setError("");
    }).catch((reason: unknown) => {
      if (controller.signal.aborted) return;
      setError(reason instanceof ReturnsRequestError ? reason.message : "No pudimos cargar tus devoluciones.");
    });
    return () => controller.abort();
  }, [orderId, reload]);

  // Nothing to offer before the delivery: the section stays out of the way unless a return already exists.
  if (overview && overview.eligibility.reason === "ORDER_NOT_DELIVERED" && !overview.returns.length) return null;

  const eligible = overview?.eligibility.eligible === true;
  const deadline = overview?.eligibility.deadline;
  const ready = lines !== undefined && lines !== null && lines.length > 0;

  return <section className="order-detail-section order-returns" aria-labelledby="order-returns-title">
    <header className="order-returns__header">
      <h2 id="order-returns-title">Devoluciones y cambios</h2>
      {overview && <Button variant="tertiary" size="sm" onClick={refresh}>Actualizar estado</Button>}
    </header>
    {!overview && !error && <p role="status" aria-live="polite">Consultando tus devoluciones…</p>}
    {error && <div role="alert" className="order-returns__error"><p>{error}</p><Button variant="secondary" size="sm" onClick={refresh}>Reintentar</Button></div>}
    {notice && <p role="status" className="order-returns__notice">{notice}</p>}
    {overview && <>
      {eligible && <div className="order-returns__offer">
        <p>¿Algo salió mal con tu pedido? {deadline ? <>Puedes solicitar una devolución o un cambio hasta el <strong>{dateOnly(deadline)}</strong>.</> : "Puedes solicitar una devolución o un cambio."}</p>
        <Button variant="primary" disabled={!ready} onClick={() => { setNotice(""); setFormOpen(true); }}>Solicitar devolución</Button>
        {!ready && <small>{lines === undefined ? "Cargando los productos del pedido…" : "No pudimos cargar los productos de este pedido."}</small>}
      </div>}
      {overview.eligibility.reason === "RETURN_WINDOW_EXPIRED" && <p className="order-returns__closed">
        El plazo de 7 días para solicitar una devolución venció{deadline ? <> el {dateOnly(deadline)}</> : ""}.
      </p>}
      {overview.returns.length > 0 && <div className="order-returns__list">
        <h3>Mis devoluciones de este pedido</h3>
        <ul>{overview.returns.map((item) => <ReturnItem key={item.returnId} orderId={orderId} item={item} />)}</ul>
        <p className="order-returns__note">Postventa responde cada solicitud. El estado se actualiza aquí cuando ellos la revisan.</p>
      </div>}
    </>}
    {formOpen && ready && <ReturnDialog orderId={orderId} lines={lines} onClose={() => setFormOpen(false)}
      onCreated={(created) => { setFormOpen(false); setNotice(`Registramos tu solicitud ${created.returnId}. Postventa la revisará.`); refresh(); }}
      onUncertain={refresh} />}
  </section>;
}

function ReturnItem({ orderId, item }: { orderId: string; item: ReturnSummary }) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<ReturnDetail | null>(null);
  const [error, setError] = useState("");
  const load = useCallback((signal?: AbortSignal) => {
    readReturnDetail(orderId, item.returnId, signal).then((data) => { if (!signal?.aborted) { setDetail(data); setError(""); } })
      .catch((reason: unknown) => { if (!signal?.aborted) setError(reason instanceof ReturnsRequestError ? reason.message : "No pudimos cargar el detalle."); });
  }, [orderId, item.returnId]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [open, load, item.state]);

  return <li className="order-returns__item">
    <div className="order-returns__summary">
      <div><strong>{item.returnId}</strong><small>{typeLabel(item.type)} · {dateOnly(item.createdAt)}</small></div>
      <span className={`order-returns__state order-returns__state--${tone(item.state)}`}>{RETURN_STATE_LABELS[item.state]}</span>
      <Button variant="tertiary" size="sm" aria-expanded={open} onClick={() => setOpen((value) => !value)}>{open ? "Ocultar detalle" : "Ver detalle"}</Button>
    </div>
    <p className="order-returns__help">{RETURN_STATE_HELP[item.state]}</p>
    {open && <div className="order-returns__detail">
      {error && <p role="alert">{error}</p>}
      {!detail && !error && <p role="status">Cargando…</p>}
      {detail && <>
        <dl>
          <div><dt>Motivo</dt><dd>{reasonLabel(detail.reason)}</dd></div>
          {detail.description && <div><dt>Tu comentario</dt><dd>{detail.description}</dd></div>}
          <div><dt>Evidencias adjuntas</dt><dd>{detail.evidenceCount}</dd></div>
          {detail.resolution?.rationale && <div><dt>Motivo del rechazo</dt><dd>{detail.resolution.rationale}</dd></div>}
          {detail.resolution?.decision === "APROBADA" && detail.resolution.resolutionType === "REEMBOLSO" && detail.resolution.refund && <div>
            <dt>Reembolso</dt><dd>{detail.resolution.refund.state === "EXITOSO" ? "Realizado" : detail.resolution.refund.state === "FALLIDO" ? "No se pudo realizar; Postventa lo reintentará" : "En proceso"}
              {detail.resolution.refund.amount !== undefined && <> · {money(detail.resolution.refund.amount, detail.resolution.refund.currency)}</>}</dd></div>}
          {detail.resolution?.decision === "APROBADA" && detail.resolution.resolutionType === "CAMBIO" && <div><dt>Cambio</dt><dd>Aprobado: te enviaremos un reemplazo sin costo.</dd></div>}
          {detail.resolution?.decision === "APROBADA" && detail.resolution.requiresPhysicalReturn && <div><dt>Siguiente paso</dt><dd>Debes entregar el producto para completar el proceso.</dd></div>}
        </dl>
        <h4>Historial</h4>
        <ol className="order-returns__timeline">{detail.history.map((entry, index) => <li key={`${entry.state}:${entry.at}:${index}`}>
          <strong>{RETURN_STATE_LABELS[entry.state]}</strong><time dateTime={entry.at}>{dateTime(entry.at)}</time></li>)}</ol>
      </>}
    </div>}
  </li>;
}

function ReturnDialog({ orderId, lines, onClose, onCreated, onUncertain }: {
  orderId: string; lines: OrderLine[]; onClose: () => void; onCreated: (created: ReturnSummary) => void; onUncertain: () => void;
}) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const [type, setType] = useState<ReturnType>("DEVOLUCION_DINERO");
  const [reason, setReason] = useState<ReturnReason | "">("");
  const [description, setDescription] = useState("");
  const [selection, setSelection] = useState<Record<string, number>>({});
  const [evidence, setEvidence] = useState<UploadedEvidence[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const panel = dialog.current;
    panel?.showModal();
    return () => { panel?.close(); };
  }, []);

  const needsEvidence = RETURN_REASONS.find((item) => item.value === reason)?.evidenceRequired === true;
  const items = lines.flatMap((line) => selection[line.sku] > 0 ? [{ sku: line.sku, quantity: selection[line.sku] }] : []);
  const valid = items.length > 0 && reason !== "" && (!needsEvidence || evidence.length > 0) && !uploading && !busy;

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    setError("");
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        if (evidence.length >= MAX_EVIDENCE) { setError(`Puedes adjuntar hasta ${MAX_EVIDENCE} archivos.`); break; }
        if (!FILE_TYPES.includes(file.type) || file.size < 1 || file.size > MAX_FILE_BYTES) {
          setError("Adjunta una imagen JPG, PNG o WebP, o un PDF de hasta 4 MB."); continue;
        }
        const uploaded = await uploadReturnEvidence(orderId, file);
        setEvidence((previous) => previous.length >= MAX_EVIDENCE ? previous : [...previous, { ...uploaded, fileName: file.name }]);
      }
    } catch (reason) {
      setError(reason instanceof ReturnsRequestError ? reason.message : "No pudimos subir el archivo.");
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    if (submitting.current || !valid) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const created = await requestReturn(orderId, {
        type, reason, items, evidence: evidence.map(({ type: evidenceType, url }) => ({ type: evidenceType, url })),
        ...(description.trim() ? { description: description.trim() } : {}),
      });
      onCreated(created);
    } catch (failure) {
      setError(failure instanceof ReturnsRequestError ? failure.message : "No pudimos registrar tu solicitud.");
      // A lost answer is checked in the list, never retried silently.
      if (failure instanceof ReturnsRequestError && (failure.code === "RESULT_UNCERTAIN" || failure.code === "RETURN_IN_PROGRESS")) onUncertain();
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="order-returns-dialog" aria-labelledby={title}
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <header><h2 id={title}>Solicitar devolución</h2>
      <button type="button" aria-label="Cerrar" disabled={busy} onClick={onClose}>×</button></header>
    <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <fieldset disabled={busy}>
        <legend>¿Qué prefieres?</legend>
        {RETURN_TYPES.map((option) => <label key={option.value} className="order-returns-dialog__choice">
          <input type="radio" name="return-type" value={option.value} checked={type === option.value} onChange={() => setType(option.value)} />
          <span><strong>{option.label}</strong><small>{option.hint}</small></span></label>)}
      </fieldset>
      <fieldset disabled={busy}>
        <legend>¿Qué productos quieres devolver?</legend>
        <ul className="order-returns-dialog__lines">{lines.map((line) => {
          const name = line.product?.name || line.description || `Producto ${line.sku}`;
          const quantity = selection[line.sku] ?? 0;
          return <li key={line.sku}>
            <label><input type="checkbox" checked={quantity > 0} onChange={(event) => setSelection((previous) => ({ ...previous, [line.sku]: event.target.checked ? 1 : 0 }))} />
              <span><strong>{name}</strong><small>SKU: {line.sku} · Compraste {line.quantity}</small></span></label>
            {quantity > 0 && <label className="order-returns-dialog__qty">Cantidad
              <select value={quantity} onChange={(event) => setSelection((previous) => ({ ...previous, [line.sku]: Number(event.target.value) }))}>
                {Array.from({ length: Math.min(line.quantity, 99) }, (_, index) => index + 1).map((value) => <option key={value} value={value}>{value}</option>)}
              </select></label>}
          </li>;
        })}</ul>
      </fieldset>
      <label className="order-returns-dialog__field">Motivo
        <select value={reason} onChange={(event) => setReason(event.target.value as ReturnReason)} disabled={busy} required>
          <option value="" disabled>Elige un motivo</option>
          {RETURN_REASONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select></label>
      <label className="order-returns-dialog__field">Cuéntanos qué pasó (opcional)
        <textarea value={description} maxLength={2000} rows={3} disabled={busy} onChange={(event) => setDescription(event.target.value)} />
        <small>{description.length}/2000</small></label>
      <div className="order-returns-dialog__field">
        <label htmlFor={`${title}-file`}>Fotos o documento {needsEvidence ? <strong>(obligatorio para este motivo)</strong> : "(opcional)"}</label>
        <input id={`${title}-file`} type="file" accept={FILE_TYPES.join(",")} multiple disabled={busy || uploading || evidence.length >= MAX_EVIDENCE}
          onChange={(event) => { void addFiles(event.target.files); event.target.value = ""; }} />
        <small>JPG, PNG, WebP o PDF de hasta 4 MB. Máximo {MAX_EVIDENCE} archivos.</small>
        {uploading && <small role="status">Subiendo…</small>}
        {evidence.length > 0 && <ul className="order-returns-dialog__files">{evidence.map((file) => <li key={file.url}>
          <span>{file.fileName ?? "Archivo adjunto"}</span>
          <button type="button" disabled={busy} onClick={() => setEvidence((previous) => previous.filter((entry) => entry.url !== file.url))}>Quitar</button></li>)}</ul>}
      </div>
      {error && <p role="alert" className="order-returns-dialog__error">{error}</p>}
      <footer>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancelar</Button>
        <Button variant="primary" type="submit" disabled={!valid} loading={busy} loadingLabel="Enviando solicitud…">Enviar solicitud</Button>
      </footer>
    </form>
  </dialog>;
}
