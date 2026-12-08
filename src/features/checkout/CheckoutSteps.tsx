import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import type { CartItemPreview } from "@/features/cart/types";
import { CheckoutItems } from "./CheckoutItems";
import { Button } from "../../shared/ui/Button";
import { TextField } from "../../shared/ui/TextField";
import { LoadingState, Skeleton } from "../../shared/ui/Skeleton";
import { formatCheckoutMoney, type CheckoutAddress, type CheckoutQuote } from "./fixtures";
import { checkoutQaEnabled } from "./qa";
import {
  addressFieldLimits,
  addressFieldOrder,
  maskPhone,
  validateAddressField,
  type DeliveryAddressDraft,
  type DeliveryAddressField,
  type DeliveryAddressFieldErrors,
} from "./address-validation";

export type { DeliveryAddressDraft, DeliveryAddressField, DeliveryAddressFieldErrors } from "./address-validation";

type CartStatus = "loading" | "ready" | "empty" | "error";

type DeliveryAddressPickerProps = {
  addresses: CheckoutAddress[];
  selectedId: string;
  loading: boolean;
  disabled: boolean;
  onSelect: (addressId: string) => void;
};

export function DeliveryAddressPicker({ addresses, selectedId, loading, disabled, onSelect }: DeliveryAddressPickerProps) {
  if (loading) {
    return <LoadingState label="Cargando tus direcciones…" className="checkout-address-skeletons">
      {[0, 1].map((key) => <div className="checkout-address checkout-address--skeleton" key={key}>
        <Skeleton variant="circle" className="checkout-skeleton-radio" />
        <div><Skeleton variant="line" className="checkout-skeleton-line short" /><Skeleton variant="line" className="checkout-skeleton-line" /></div>
      </div>)}
    </LoadingState>;
  }
  if (addresses.length === 0) return <p>Aún no tienes direcciones guardadas.</p>;
  return <fieldset className="checkout-addresses">
    <legend>Direcciones guardadas</legend>
    {addresses.map((address) => {
      const selected = selectedId === address.addressId;
      return <label className={`checkout-address${selected ? " is-selected" : ""}`} key={address.addressId}>
        <input type="radio" name="address" checked={selected} disabled={disabled}
          onChange={() => onSelect(address.addressId)} />
        <span className="checkout-address-body">
          <strong>{address.label || "Dirección"}</strong>
          <span>{address.street}, {address.district}, {address.province}</span>
          {/* The BFF (BE #331) does not return phone: omit the whole block, visual and accessible. */}
          <small className="checkout-muted">{address.department}{address.phone && <> · <span aria-hidden="true">Tel. {maskPhone(address.phone)}</span>
            <span className="sr-only">Teléfono terminado en {address.phone.slice(-3)}</span></>}</small>
        </span>
      </label>;
    })}
  </fieldset>;
}

type NewDeliveryAddressFormProps = {
  values: DeliveryAddressDraft;
  error: string;
  fieldErrors: DeliveryAddressFieldErrors;
  busy: boolean;
  firstAddress: boolean;
  onChange: (field: DeliveryAddressField, value: string) => void;
  onCancel: () => void;
  onSave: () => void;
};

const fieldCopy: Record<DeliveryAddressField, { label: string; hint?: string; type?: string; autoComplete?: string; required: boolean }> = {
  label: { label: "Etiqueta (opcional)", hint: "Un nombre breve para reconocerla, por ejemplo «Casa».", required: false },
  street: { label: "Dirección", hint: "Calle o avenida, número y, si aplica, dpto. o interior.", autoComplete: "address-line1", required: true },
  department: { label: "Departamento", autoComplete: "address-level1", required: true },
  province: { label: "Provincia", autoComplete: "address-level2", required: true },
  district: { label: "Distrito", autoComplete: "address-level3", required: true },
  reference: { label: "Referencia (opcional)", hint: "Ayuda para encontrar el lugar. No incluyas datos personales.", required: false },
  phone: { label: "Teléfono", hint: "Contacto para la entrega. Solo números, por ejemplo 987654321.", type: "tel", autoComplete: "tel", required: true },
};

export function NewDeliveryAddressForm({ values, error, fieldErrors, busy, firstAddress, onChange, onCancel, onSave }: NewDeliveryAddressFormProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [touched, setTouched] = useState<Partial<Record<DeliveryAddressField, boolean>>>({});
  const [submitAttempt, setSubmitAttempt] = useState(0);
  useLayoutEffect(() => { headingRef.current?.focus(); }, []);
  useEffect(() => {
    if (submitAttempt === 0) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [submitAttempt, fieldErrors]);

  // Server errors (400) win; otherwise inline help appears once the buyer leaves the field
  // or tries to save, and disappears as soon as the value becomes valid.
  const shownError = (field: DeliveryAddressField) =>
    fieldErrors[field] ?? (touched[field] ? validateAddressField(field, values[field]) : undefined);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setTouched(Object.fromEntries(addressFieldOrder.map((field) => [field, true])));
    setSubmitAttempt((attempt) => attempt + 1);
    onSave();
  }

  const field = (name: DeliveryAddressField) => {
    const copy = fieldCopy[name];
    return <TextField key={name} label={copy.label} name={name} type={copy.type} autoComplete={copy.autoComplete}
      required={copy.required} aria-required={copy.required} maxLength={addressFieldLimits[name]} disabled={busy}
      value={values[name]} hint={copy.hint} error={shownError(name)}
      onChange={(event) => onChange(name, event.target.value)}
      onBlur={() => setTouched((current) => current[name] ? current : { ...current, [name]: true })} />;
  };

  return <form ref={formRef} className="checkout-form" onSubmit={submit} noValidate aria-busy={busy || undefined}>
    <h3 ref={headingRef} tabIndex={-1}>Nueva dirección</h3>
    {firstAddress && <p>Aún no tienes direcciones guardadas. Registra una para continuar con tu compra.</p>}
    <p className="checkout-muted">Todos los campos son obligatorios, salvo la etiqueta y la referencia.</p>
    {field("label")}
    {field("street")}
    <div className="checkout-form-row">{field("department")}{field("province")}{field("district")}</div>
    {field("reference")}
    {field("phone")}
    {error && <div role="alert" className="checkout-error checkout-error-box"><p>{error}</p><p>Tus datos se conservaron; puedes intentarlo de nuevo.</p></div>}
    <div className="checkout-actions">
      {!firstAddress && <Button type="button" variant="tertiary" disabled={busy} onClick={onCancel}>Cancelar</Button>}
      <Button type="submit" loading={busy} loadingLabel="Guardando dirección…" disabled={busy}>Guardar y usar esta dirección</Button>
    </div>
  </form>;
}

type AddressStepContainerProps = {
  cartStatus: CartStatus;
  cartItems: CartItemPreview[];
  cartError: string;
  addressLoading: boolean;
  addressLoadError: string;
  addressRequiresAuthentication: boolean;
  addresses: CheckoutAddress[];
  selectedId: string;
  addingAddress: boolean;
  addressDraft: DeliveryAddressDraft;
  addressError: string;
  addressFieldErrors: DeliveryAddressFieldErrors;
  addressStatusMessage: string;
  busy: boolean;
  onRetryCart: () => void;
  onRetryAddresses: () => void;
  onSelectAddress: (addressId: string) => void;
  onAddressDraftChange: (field: DeliveryAddressField, value: string) => void;
  onAddAddress: () => void;
  onCancelAddress: () => void;
  onSaveAddress: () => void;
  onContinue: () => void;
};

export function AddressStepContainer(props: AddressStepContainerProps) {
  const { cartStatus, cartItems, cartError, addressLoading, addressLoadError,
    addressRequiresAuthentication, addresses, selectedId, addingAddress, addressDraft, addressError, addressFieldErrors,
    addressStatusMessage, busy, onRetryCart, onRetryAddresses, onSelectAddress, onAddressDraftChange,
    onAddAddress, onCancelAddress, onSaveAddress, onContinue } = props;
  const selectedAddress = addresses.some((address) => address.addressId === selectedId);
  const addAddressButtonRef = useRef<HTMLButtonElement>(null);
  const restoreFocusAfterCancel = useRef(false);
  useEffect(() => {
    if (!addingAddress && restoreFocusAfterCancel.current) {
      addAddressButtonRef.current?.focus();
      restoreFocusAfterCancel.current = false;
    }
  }, [addingAddress]);

  function cancelAddressForm() {
    restoreFocusAfterCancel.current = true;
    onCancelAddress();
  }

  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  return <section className="checkout-card checkout-address-step" aria-labelledby="address-title">
    <div className="checkout-address-main">
      <h2 id="address-title">¿Dónde entregamos tu pedido?</h2>
      {addressStatusMessage && <p role="status" className="checkout-success-box">{addressStatusMessage}</p>}
      {addressLoadError ? <div role="alert" className="checkout-error checkout-error-box">
        <p>{addressLoadError}</p>
        {addressRequiresAuthentication
          ? <Link className="button button--secondary button--md" href="/login?returnTo=%2Fcheckout">Iniciar sesión</Link>
          : <Button variant="secondary" disabled={busy || addressLoading} onClick={onRetryAddresses}>Reintentar carga de direcciones</Button>}
      </div> : addingAddress ? <NewDeliveryAddressForm values={addressDraft} error={addressError} fieldErrors={addressFieldErrors}
        busy={busy} firstAddress={addresses.length === 0} onChange={onAddressDraftChange}
        onCancel={cancelAddressForm} onSave={onSaveAddress} /> : <>
          <DeliveryAddressPicker addresses={addresses} selectedId={selectedId} loading={addressLoading} disabled={busy}
            onSelect={onSelectAddress} />
          {!addressLoading && <Button ref={addAddressButtonRef} className="checkout-add-address" variant="secondary"
            disabled={busy} onClick={onAddAddress}>Agregar nueva dirección</Button>}
        </>}
    </div>
    <aside className="checkout-cart-summary" aria-labelledby="cart-summary-title">
      <h3 id="cart-summary-title">Tu pedido</h3>
      {cartStatus === "loading" && <p role="status">Consultando tu carrito actual…</p>}
      {cartStatus === "ready" && <>
        <p className="checkout-muted">{cartCount === 1 ? "Se encontró 1 producto" : `Se encontraron ${cartCount} productos`} para esta compra.</p>
        <CheckoutItems items={cartItems} />
      </>}
      {cartStatus === "empty" && <p role="alert" className="checkout-error">Tu carrito está vacío o ya no tiene productos disponibles. No puedes continuar hasta revisarlo.</p>}
      {cartStatus === "error" && <div role="alert" className="checkout-error"><p>{cartError}</p><Button variant="secondary" onClick={onRetryCart}>Reintentar consulta del carrito</Button></div>}
    </aside>
    <div className="checkout-actions checkout-address-actions">
      <Link className="button button--tertiary button--md" href="/carrito">Volver al carrito</Link>
      {!addingAddress && !addressLoadError && <Button onClick={onContinue} loading={busy}
        disabled={!selectedAddress || busy || addressLoading || cartStatus !== "ready"}>Continuar al resumen</Button>}
    </div>
  </section>;
}


/** Fecha aproximada a partir del plazo de la cotización (Baymard: fecha concreta, no solo plazo). */
function estimatedArrival(days: number) {
  if (!Number.isFinite(days) || days < 0) return "";
  const date = new Date(Date.now() + days * 86_400_000);
  return `Llegada aprox. ${new Intl.DateTimeFormat("es-PE", { weekday: "short", day: "numeric", month: "short", timeZone: "America/Lima" }).format(date)}`;
}

type CheckoutOrderSummaryProps = {
  quote: CheckoutQuote;
  cartItems: CartItemPreview[];
  address?: CheckoutAddress;
};

export function CheckoutOrderSummary({ quote, address, cartItems }: CheckoutOrderSummaryProps) {
  const sources = quote.sources ?? {
    pricing: "UNKNOWN" as const,
    shipping: "UNKNOWN" as const,
    benefits: "UNKNOWN" as const,
    inventoryRevalidation: "UNKNOWN" as const,
  };
  const sourceLabel = (source: string) => ({
    G2_REAL: "G2 (REAL)",
    G6_REAL: "G6 (REAL)",
    G5_FIXTURE: "fixture G5",
    MOCK: "MOCK",
    NOT_QUOTED: "no cotizado",
    UNKNOWN: "no informado",
  }[source] ?? "no informado");
  const readOnlyPriceCheck = sources.pricing === "G6_REAL" && sources.shipping === "NOT_QUOTED";
  const inventoryLabel = (availability: NonNullable<CheckoutQuote["lines"][number]["availability"]>) => ({
    AVAILABLE: "Disponible",
    STOCK_LOW: "Stock bajo",
    OUT_OF_STOCK: "Agotado",
    UNDETERMINED: "Indeterminada",
  })[availability];
  return <>
    <p className="checkout-summary-address"><span className="checkout-summary-address__label">{readOnlyPriceCheck && checkoutQaEnabled ? "Dirección de prueba (MOCK)" : "Entrega en"}</span>{address?.label ? `${address.label}: ` : ""}{address?.street}, {address?.district}</p>
    <h3>Productos ({quote.lines.length})</h3>
    <CheckoutItems items={quote.lines} cartItems={cartItems} showUnitPrice />
    {readOnlyPriceCheck && quote.lines.some((line) => line.availability) && <p className="checkout-muted">
      Disponibilidad G6 (REAL): {quote.lines.filter((line) => line.availability).map((line) => `${line.sku}: ${inventoryLabel(line.availability!)}`).join(", ")}
    </p>}
    {checkoutQaEnabled && <details className="checkout-price-details">
      <summary>{readOnlyPriceCheck ? "Alcance de esta consulta" : "Cómo se calculan los importes"}</summary>
      <p role="note">
        {readOnlyPriceCheck
          ? "Precio y disponibilidad consultados a G6 (REAL). La disponibilidad es una lectura comercial, no reserva unidades. El envío no está cotizado; preparación y pedido deshabilitados."
          : `La disponibilidad se verificará al preparar la compra; fuente configurada: ${sourceLabel(sources.inventoryRevalidation)}. El envío, los beneficios y el total no se consideran REAL salvo que su fuente lo confirme.`}
      </p>
    </details>}
  </>;
}

export function CheckoutTotalsSummary({ quote }: { quote: CheckoutQuote }) {
  return <aside className="checkout-summary-rail" aria-label="Resumen del pedido">
    <h3>Tu resumen</h3>
    <CheckoutTotalsDetails quote={quote} />
  </aside>;
}

/** Desglose de importes (subtotal, descuento, envío, total estimado y vigencia), reutilizable en cualquier panel. */
export function CheckoutTotalsDetails({ quote }: { quote: CheckoutQuote }) {
  const sourceLabel = (source: string) => ({
    G2_REAL: "G2 (REAL)",
    G6_REAL: "G6 (REAL)",
    G5_FIXTURE: "fixture G5",
    MOCK: "MOCK",
    NOT_QUOTED: "no cotizado",
    UNKNOWN: "no informado",
  }[source] ?? "no informado");
  const componentSources = [quote.sources?.pricing ?? "UNKNOWN", quote.sources?.shipping ?? "UNKNOWN", quote.sources?.benefits ?? "UNKNOWN"];
  const readOnlyPriceCheck = quote.sources?.pricing === "G6_REAL" && quote.sources.shipping === "NOT_QUOTED";
  const knownSources = componentSources.filter((source) => source !== "UNKNOWN");
  const totalSourceLabel = readOnlyPriceCheck ? "envío no cotizado" : !checkoutQaEnabled || knownSources.length === 0 ? ""
    : new Set(knownSources).size > 1 ? "· fuentes mixtas"
      : knownSources[0] === "G6_REAL" ? "· G6 (REAL)" : `· ${sourceLabel(knownSources[0])}`;
  const sourceTag = (source?: string) => checkoutQaEnabled && source && source !== "UNKNOWN" ? <small>({sourceLabel(source)})</small> : null;
  return <>
    <dl className="checkout-totals">
      <div><dt>Subtotal{sourceTag(quote.sources?.pricing)}</dt><dd>{formatCheckoutMoney(quote.subtotal)}</dd></div>
      <div><dt>Descuento{sourceTag(quote.sources?.benefits)}</dt><dd>{quote.sources?.benefits === "NOT_QUOTED" ? "No cotizado" : `−${formatCheckoutMoney(quote.discount)}`}</dd></div>
      <div><dt>Envío{sourceTag(quote.sources?.shipping)}</dt><dd>{quote.sources?.shipping === "NOT_QUOTED" ? "No cotizado" : formatCheckoutMoney(quote.shipping)}</dd></div>
      {!readOnlyPriceCheck && <div><dt>Entrega estimada</dt><dd>{quote.estimatedDays} días<small className="checkout-eta">{estimatedArrival(quote.estimatedDays)}</small></dd></div>}
      <div className="checkout-total"><dt>{readOnlyPriceCheck ? quote.sources?.benefits === "NOT_QUOTED" ? "Subtotal de productos" : "Importe parcial" : "Total estimado"}<small>{totalSourceLabel}</small></dt><dd>{formatCheckoutMoney(quote.total)}</dd></div>
    </dl>
    <p className="checkout-muted">{readOnlyPriceCheck
      ? `Envío no cotizado${quote.sources?.benefits === "NOT_QUOTED" ? "; promociones no cotizadas" : ""}; no es un total de compra.`
      : `Cotización vigente hasta ${new Date(quote.expiresAt).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" })}`}</p>
  </>;
}

type CheckoutQuoteContainerProps = {
  quote: CheckoutQuote;
  backendMockEnabled: boolean;
  bff: boolean;
  expired: boolean;
  invalid: boolean;
  stockUnavailable: boolean;
  children: ReactNode;
};

export function CheckoutQuoteContainer({ quote, backendMockEnabled, bff, expired, invalid, stockUnavailable, children }: CheckoutQuoteContainerProps) {
  const g6ReadOnly = quote.sources?.pricing === "G6_REAL" && quote.sources.shipping === "NOT_QUOTED";
  const quoteSourceLabel = g6ReadOnly ? "Lectura comercial G6 (REAL), solo precio y disponibilidad"
    : quote.sources?.shipping === "G2_REAL" ? "Cotización de envío G2 (REAL)"
      : bff ? "Cotización de homologación" : `Cotización ${backendMockEnabled ? "Backend MOCK" : "de demostración"}`;
  return <section className="checkout-card" aria-labelledby="summary-title">
    <h2 id="summary-title">Resumen de envío</h2>
    {children}
    {(expired || invalid) && <p role="alert" className="checkout-error">{stockUnavailable ?
      "La disponibilidad cambió. Revisa tu carrito o actualiza el resumen antes de continuar." :
      invalid ? "La cotización fue invalidada. Actualiza el resumen para continuar." :
        "La cotización venció. Actualiza el resumen para continuar."}</p>}
    {checkoutQaEnabled && <p className="checkout-muted">{quoteSourceLabel} · vence {new Date(quote.expiresAt).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" })}</p>}
  </section>;
}

type CouponFormProps = {
  value: string;
  busy: boolean;
  disabled: boolean;
  hint: string;
  message: string;
  suggestedCodes?: string[];
  onChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function CouponForm({ value, busy, disabled, hint, message, suggestedCodes = [], onChange, onSubmit }: CouponFormProps) {
  return <section className="checkout-promo" aria-labelledby="checkout-promo-title">
    <div className="checkout-promo__heading">
      <span className="checkout-promo__icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="m20.6 13.4-7.2 7.2a2 2 0 0 1-2.8 0L3 13V4h9l8.6 8.6a.6.6 0 0 1 0 .8Z" />
          <circle cx="7.5" cy="8.5" r="1.25" />
        </svg>
      </span>
      <div>
        <p className="checkout-promo__eyebrow">Beneficios Inka</p>
        <h3 id="checkout-promo-title">Ahorra en tu compra</h3>
        <p>Activa un código promocional antes de continuar.</p>
      </div>
    </div>
    <form className="checkout-coupon-form checkout-promo__form" onSubmit={onSubmit}>
      <TextField label="Código promocional" value={value} onChange={(event) => onChange(event.target.value)}
        placeholder="Tu código" autoCapitalize="characters" autoComplete="off"
        hint={suggestedCodes.length ? undefined : hint} />
      <Button type="submit" loading={busy} disabled={disabled || busy}>Aplicar código</Button>
    </form>
    {suggestedCodes.length > 0 && <div className="checkout-promo__codes" role="group" aria-label="Códigos promocionales disponibles">
      <span>Prueba uno de estos</span>
      <div>{suggestedCodes.map((code) => <button key={code} type="button" className="checkout-promo__code"
        aria-label={`Seleccionar código ${code}`} aria-pressed={value === code} disabled={disabled || busy}
        onClick={() => onChange(code)}><strong>{code}</strong><span>Usar</span></button>)}</div>
    </div>}
    {message && <p role="status" className="checkout-promo__message">{message}</p>}
  </section>;
}

type SelectedBenefitProps = {
  benefit: NonNullable<CheckoutQuote["selectedBenefit"]>;
  busy: boolean;
  disabled: boolean;
  message: string;
  onRemove: () => void;
};

export function SelectedBenefit({ benefit, busy, disabled, message, onRemove }: SelectedBenefitProps) {
  const kind = benefit.type === "COUPON" ? "Cupón" : benefit.type === "PROMOTION" ? "Promoción" : "Beneficio";
  return <div className="checkout-coupon">
    <p>{kind} {kind === "Promoción" ? "aplicada" : "aplicado"}: {benefit.id}</p>
    {benefit.type === "COUPON" && <Button type="button" variant="tertiary" onClick={onRemove} loading={busy} disabled={busy || disabled}>Quitar cupón</Button>}
    {message && <p role="status">{message}</p>}
  </div>;
}
