"use client";

import { useCallback, useEffect, useReducer, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { getCartApi } from "@/features/cart/api";
import { Button } from "../../shared/ui/Button";
import {
  AddressStepContainer,
  CheckoutOrderSummary,
  CheckoutQuoteContainer,
  CheckoutTotalsSummary,
  CouponForm,
  SelectedBenefit,
  type DeliveryAddressField,
  type DeliveryAddressFieldErrors,
} from "./CheckoutSteps";
import { emptyAddressDraft, validateAddressDraft, type DeliveryAddressDraft } from "./address-validation";
import {
  applyFixtureCoupon,
  checkoutFixtureAddresses,
  checkoutFixtureCart,
  createIntegrationFixtureQuote,
  createFixtureQuote,
  type CheckoutIntegrationScenario,
  removeFixtureCoupon,
  type CheckoutAddress,
  type CheckoutQuote,
  formatCheckoutMoney,
} from "./fixtures";
import { backendMockEnabled, checkoutApi, checkoutErrorMessage, CheckoutApiError, isVerifiedPaidOperation, type CheckoutCartSnapshot, type CheckoutOperation, type Contact, type ShippingPriceChange } from "./api";
import { checkoutOperationReducer, initialCheckoutOperationState } from "./checkout-operation-state";
import { CheckoutProgress, CheckoutSummaryAside, OrderConfirmationContainer, OrderCreationForm, OrderSubmissionStatus, PreparationOutcome, type ContactField, type ContactFieldErrors } from "./CheckoutComponents";
import { checkoutQaEnabled } from "./qa";
import "./checkout.css";
import "./checkout-h5.css";

type Step = "address" | "summary" | "prepare" | "order" | "confirmed";
const contextFailureCodes = new Set([
  "QUOTE_EXPIRED",
  "REVALIDATION_CHANGED",
  "CHECKOUT_CONTEXT_CHANGED",
  "STOCK_NOT_AVAILABLE",
  "OPERATION_NOT_PREPARED",
  "PREPARATION_CONTEXT_UNAVAILABLE",
  "PREPARATION_FAILED",
  "SHIPPING_ADDRESS_CHANGED",
  "SHIPPING_QUOTE_CONTEXT_UNAVAILABLE",
]);
const addressFormFields = new Set<DeliveryAddressField>([
  "label", "street", "district", "province", "department", "reference", "phone",
]);
const contactFormFields = new Set<ContactField>([
  "fullName", "documentType", "documentNumber", "phone", "email",
]);

function mapAddressFieldErrors(fields: string[] | undefined): DeliveryAddressFieldErrors {
  const errors: DeliveryAddressFieldErrors = {};
  for (const field of fields ?? []) {
    if (addressFormFields.has(field as DeliveryAddressField)) {
      errors[field as DeliveryAddressField] = "Revisa este campo.";
    }
  }
  return errors;
}

function mapContactFieldErrors(fields: string[] | undefined): ContactFieldErrors {
  const errors: ContactFieldErrors = {};
  for (const field of fields ?? []) {
    if (contactFormFields.has(field as ContactField)) {
      errors[field as ContactField] = "Revisa este campo.";
    }
  }
  return errors;
}

/** Modo `bff`: el flujo usa la sesión de la cuenta y el BFF real (se resuelve en la compilación). */
const checkoutBffEnabled = process.env.NEXT_PUBLIC_CHECKOUT_MODE === "bff";

export function CheckoutFlow({ fromCart = false }: { fromCart?: boolean } = {}) {
  const usesCurrentCart = backendMockEnabled || fromCart;
  const [step, setStep] = useState<Step>("address");
  const [fixtureScenario, setFixtureScenario] = useState<"default" | CheckoutIntegrationScenario>("default");
  const [addresses, setAddresses] = useState<CheckoutAddress[]>(backendMockEnabled ? [] : checkoutFixtureAddresses);
  const [selectedId, setSelectedId] = useState(backendMockEnabled ? "" : checkoutFixtureAddresses[0]?.addressId ?? "");
  const [addressLoading, setAddressLoading] = useState(backendMockEnabled);
  const [cartSnapshot, setCartSnapshot] = useState<CheckoutCartSnapshot | null>(usesCurrentCart ? null : {
    cartId: null,
    version: checkoutFixtureCart.version,
    items: checkoutFixtureCart.lines,
  });
  const [cartStatus, setCartStatus] = useState<"loading" | "ready" | "empty" | "error">(usesCurrentCart ? "loading" : "ready");
  const [cartError, setCartError] = useState("");
  const [cartReloadKey, setCartReloadKey] = useState(0);
  const [addressReloadKey, setAddressReloadKey] = useState(0);
  const [addressLoadError, setAddressLoadError] = useState("");
  const [addressRequiresAuthentication, setAddressRequiresAuthentication] = useState(false);
  const [addingAddress, setAddingAddress] = useState(false);
  const [addressError, setAddressError] = useState("");
  const [addressDraft, setAddressDraft] = useState<DeliveryAddressDraft>(emptyAddressDraft);
  const [addressFieldErrors, setAddressFieldErrors] = useState<DeliveryAddressFieldErrors>({});
  const [addressStatusMessage, setAddressStatusMessage] = useState("");
  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const quoteRef = useRef<CheckoutQuote | null>(null);
  const quoteRequest = useRef(0);
  const [quoteInvalid, setQuoteInvalid] = useState(false);
  const [stockUnavailable, setStockUnavailable] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [couponMessage, setCouponMessage] = useState("");
  const [consented, setConsented] = useState(false);
  const [hasPreparationAttempt, setHasPreparationAttempt] = useState(false);
  const [operationState, dispatchOperationState] = useReducer(checkoutOperationReducer, initialCheckoutOperationState);
  const { operationId, recoveryOffered } = operationState;
  const setOperationId = useCallback((nextOperationId: string) => {
    dispatchOperationState({ type: "operation-changed", operationId: nextOperationId });
  }, []);
  const setRecoveryOffered = useCallback((offered: boolean) => {
    dispatchOperationState(offered
      ? { type: "recovery-offered", operationId }
      : { type: "recovery-cleared" });
  }, [operationId]);
  const [orderId, setOrderId] = useState("");
  const [verifiedOrder, setVerifiedOrder] = useState<CheckoutOperation | null>(null);
  const [copyMessage, setCopyMessage] = useState("");
  const [orderSubmission, setOrderSubmission] = useState<"READY" | "UNCERTAIN" | "REJECTED" | "NOT_PREPARED">("READY");
  const [shippingPriceChange, setShippingPriceChange] = useState<ShippingPriceChange | null>(null);
  const orderKey = useRef<string | null>(null);
  const preparationKey = useRef<{ quoteId: string; cartVersion: number; key: string } | null>(null);
  const benefitRequest = useRef(0);
  const preparationAttempt = useRef(0);
  const preparationSubmitting = useRef(false);
  const contactRef = useRef<Contact | null>(null);
  const submitting = useRef(false);
  const [contact, setContact] = useState<Contact>({ fullName: "", documentType: "DNI", documentNumber: "", phone: "", email: "" });
  const [contactFieldErrors, setContactFieldErrors] = useState<ContactFieldErrors>({});
  const [contactErrorFocusRequest, setContactErrorFocusRequest] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  const currentProgressStep = step === "address" ? 0 : step === "summary" ? 1 : step === "prepare" ? 2 : 3;
  const readOnlyG6Quote = quote?.sources?.pricing === "G6_REAL" && quote.sources.shipping === "NOT_QUOTED";
  const orderNotPrepared = step === "order" && orderSubmission === "NOT_PREPARED";
  const pageHeading = step === "summary" && readOnlyG6Quote ? "Precio y disponibilidad"
    : step === "summary" ? "Revisa tu pedido"
    : step === "prepare" ? "Pago simulado"
      : orderNotPrepared ? "No podemos crear tu pedido"
      : step === "order" ? "Confirma y crea tu pedido"
        : "Finaliza tu compra";
  const pageDescription = step === "summary" && readOnlyG6Quote
    ? "Consulta de precio y disponibilidad, sin cotización de envío ni compra."
    : step === "summary" ? "Revisa tus productos, la dirección de entrega y el total estimado antes de continuar."
    : step === "prepare" ? "Revisa el total y confirma para continuar."
      : orderNotPrepared ? "Necesitas preparar de nuevo la operación antes de crear el pedido."
      : step === "order" ? "Completa tus datos de contacto para registrar tu pedido."
        : checkoutQaEnabled ? "Datos de prueba · no se realizan cobros reales"
        : "Elige dónde entregaremos tu pedido.";
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (previousStep.current !== step) {
      headingRef.current?.focus();
      previousStep.current = step;
    }
  }, [step]);
  const invalidateQuote = useCallback(() => {
    quoteRequest.current += 1;
    benefitRequest.current += 1;
    quoteRef.current = null;
    setQuote(null);
    setCouponMessage("");
    setQuoteInvalid(false);
    setStockUnavailable(false);
    setShippingPriceChange(null);
    setOperationId("");
    setConsented(false);
    preparationKey.current = null;
    setHasPreparationAttempt(false);
    orderKey.current = null;
    contactRef.current = null;
  }, [setOperationId]);
  const requireAddressAuthentication = useCallback((error: unknown) => {
    setAddresses([]);
    setSelectedId("");
    setAddingAddress(false);
    setAddressDraft(emptyAddressDraft);
    setAddressError("");
    setAddressFieldErrors({});
    setAddressStatusMessage("");
    setAddressLoadError(checkoutErrorMessage(error, "Tu sesión venció. Inicia sesión para continuar con tu compra."));
    setAddressRequiresAuthentication(true);
    invalidateQuote();
    setStep("address");
  }, [invalidateQuote]);
  useEffect(() => {
    if (!backendMockEnabled) return;
    let active = true;
    checkoutApi.listAddresses().then((items) => {
      if (!active) return;
      setAddresses(items);
      setSelectedId(items[0]?.addressId ?? "");
      setAddingAddress(items.length === 0);
      setAddressError("");
      setAddressFieldErrors({});
      setAddressLoadError("");
      setAddressRequiresAuthentication(false);
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof CheckoutApiError && error.status === 401) {
        requireAddressAuthentication(error);
      } else {
        setAddressLoadError(checkoutErrorMessage(error, "No se pudieron cargar las direcciones."));
      }
    }).finally(() => { if (active) setAddressLoading(false); });
    return () => { active = false; };
  }, [addressReloadKey, requireAddressAuthentication]);
  const readShoppingCart = useCallback(async (): Promise<CheckoutCartSnapshot> => {
    if (backendMockEnabled) return checkoutApi.getCurrentCart();
    const snapshot = await getCartApi(false);
    if (snapshot.items.some(item => !item.unitPrice || item.unitPrice.currency !== "PEN" ||
      !Number.isFinite(item.unitPrice.amount) || item.unitPrice.amount < 0 || item.attention)) {
      throw new CheckoutApiError(409, "CART_INCOMPLETE");
    }
    const subtotal = snapshot.subtotal?.amount ??
      snapshot.items.reduce((sum, item) => sum + (item.unitPrice?.amount ?? 0) * item.quantity, 0);
    return {
      ...snapshot,
      items: snapshot.items.map(item => ({ ...item, unitPrice: item.unitPrice?.amount })),
      subtotal: Math.round(subtotal * 100) / 100,
    };
  }, []);
  useEffect(() => {
    if (!usesCurrentCart) return;
    let active = true;
    readShoppingCart().then((snapshot) => {
      if (!active) return;
      setCartSnapshot(snapshot);
      setCartStatus(snapshot.items.length > 0 ? "ready" : "empty");
    }).catch((error: unknown) => {
      if (!active) return;
      setCartStatus("error");
      setCartError(checkoutErrorMessage(error, "No pudimos consultar el carrito."));
    });
    return () => { active = false; };
  }, [cartReloadKey, readShoppingCart, usesCurrentCart]);
  const selectedAddress = addresses.find((address) => address.addressId === selectedId);
  const expired = quote !== null && now > 0 && quote.expiresAt <= now;

  function replaceQuote(next: CheckoutQuote | null) {
    quoteRef.current = next;
    setQuote(next);
  }

  function retryCartLoad() {
    setCartStatus("loading");
    setCartError("");
    setCartReloadKey((key) => key + 1);
  }

  function retryAddressLoad() {
    setAddressLoading(true);
    setAddressLoadError("");
    setAddressRequiresAuthentication(false);
    setAddressReloadKey((key) => key + 1);
  }

  function changeAddressDraft(field: DeliveryAddressField, value: string) {
    setAddressDraft((current) => ({ ...current, [field]: value }));
    clearAddressFieldError(field);
  }

  function clearAddressFieldError(field: DeliveryAddressField) {
    setAddressFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function returnToAddress() {
    quoteRequest.current += 1;
    benefitRequest.current += 1;
    setBusy(false);
    setStep("address");
  }

  async function quoteCurrentCart(addressId: string): Promise<CheckoutQuote> {
    if (!usesCurrentCart) return fixtureScenario === "default"
      ? createFixtureQuote(addressId)
      : createIntegrationFixtureQuote(addressId, fixtureScenario);
    const snapshot = await readShoppingCart();
    setCartSnapshot(snapshot);
    if (snapshot.items.length === 0) {
      setCartStatus("empty");
      throw new CheckoutApiError(409, "CART_EMPTY");
    }
    setCartStatus("ready");
    if (!backendMockEnabled) {
      return createFixtureQuote(addressId, Date.now(), { version: snapshot.version, lines: snapshot.items, subtotal: snapshot.subtotal ?? 0 });
    }
    return checkoutApi.createQuote(addressId, snapshot.version);
  }

  function selectFixtureScenario(scenario: "default" | CheckoutIntegrationScenario) {
    if (backendMockEnabled || scenario === fixtureScenario) return;
    setFixtureScenario(scenario);
    const lines = scenario === "default" ? checkoutFixtureCart.lines : [{
      sku: scenario === "nike-pitch" ? "NIK-PITCH-05" : "ADI-ENT22-AZU-M",
      quantity: 1,
    }];
    setCartSnapshot({ cartId: null, version: scenario === "default" ? checkoutFixtureCart.version : checkoutFixtureCart.version + 1, items: lines });
    invalidateQuote();
  }

  async function continueToSummary() {
    if (!selectedAddress || busy || cartStatus !== "ready") return;
    setBusy(true);
    setNotice("");
    const requestId = ++quoteRequest.current;
    const addressId = selectedAddress.addressId;
    try {
      const nextQuote = await quoteCurrentCart(addressId);
      if (requestId !== quoteRequest.current || selectedId !== addressId) return;
      replaceQuote(nextQuote as CheckoutQuote);
      setShippingPriceChange(null);
      setQuoteInvalid(false);
      setStockUnavailable(false);
      preparationKey.current = null;
      setHasPreparationAttempt(false);
      setCouponMessage("");
      setStep("summary");
    } catch (error: unknown) {
      if (error instanceof CheckoutApiError && error.status === 401) {
        requireAddressAuthentication(error);
        return;
      }
      setNotice(checkoutErrorMessage(error, "No se pudo calcular el envío."));
    } finally {
      setBusy(false);
    }
  }

  async function refreshQuote() {
    if (!selectedAddress || busy) return;
    setBusy(true);
    const requestId = ++quoteRequest.current;
    const addressId = selectedAddress.addressId;
    benefitRequest.current += 1;
    try {
      const next = await quoteCurrentCart(addressId);
      if (requestId !== quoteRequest.current || selectedId !== addressId) return;
      replaceQuote(next);
      setShippingPriceChange(null);
      setQuoteInvalid(false);
      setStockUnavailable(false);
      preparationKey.current = null;
      setHasPreparationAttempt(false);
      setOperationId("");
      setConsented(false);
      orderKey.current = null;
      contactRef.current = null;
      setCouponMessage("La cotización se actualizó.");
    } catch (error: unknown) {
      if (error instanceof CheckoutApiError && error.status === 401) {
        requireAddressAuthentication(error);
        return;
      }
      setCouponMessage(checkoutErrorMessage(error, "No se pudo actualizar la cotización."));
    } finally {
      setBusy(false);
    }
  }

  function saveAddress() {
    if (busy) return;
    setAddressError("");
    setAddressStatusMessage("");
    const localErrors = validateAddressDraft(addressDraft);
    if (Object.keys(localErrors).length > 0) {
      setAddressFieldErrors(localErrors);
      return;
    }
    const reference = addressDraft.reference.trim();
    const label = addressDraft.label.trim();
    const address = {
      ...(label ? { label } : {}), street: addressDraft.street.trim(), district: addressDraft.district.trim(),
      province: addressDraft.province.trim(), department: addressDraft.department.trim(),
      ...(reference ? { reference } : {}), phone: addressDraft.phone.replace(/[\s-]/g, ""),
    };
    setBusy(true);
    const requestId = ++quoteRequest.current;
    const save = backendMockEnabled
      ? checkoutApi.createAddress(address)
      : Promise.resolve({ ...address, addressId: `ADR-MOCK-${String(addresses.length + 1).padStart(4, "0")}` });
    save.then((saved) => {
      if (requestId !== quoteRequest.current) return;
      invalidateQuote();
      setAddresses((current) => [...current, saved]);
      setSelectedId(saved.addressId);
      setAddressError("");
      setAddressFieldErrors({});
      setAddressStatusMessage(`La dirección «${saved.label || saved.street}» se guardó y quedó seleccionada.`);
      setAddressDraft(emptyAddressDraft);
      setAddingAddress(false);
    }).catch((error: unknown) => {
      if (error instanceof CheckoutApiError && error.status === 401) {
        requireAddressAuthentication(error);
        return;
      }
      const fieldErrors = error instanceof CheckoutApiError && error.status === 400
        ? mapAddressFieldErrors(error.fields)
        : {};
      setAddressFieldErrors(fieldErrors);
      setAddressError(Object.keys(fieldErrors).length > 0
        ? ""
        : checkoutErrorMessage(error, "No se pudo guardar la dirección."));
    }).finally(() => setBusy(false));
  }

  function applyCoupon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!quote || quoteInvalid || expired) return;
    setBusy(true);
    const requestId = ++benefitRequest.current;
    const sourceQuote = quote;
    const normalized = coupon.trim().toUpperCase();
    const apply = backendMockEnabled
      ? checkoutApi.applyBenefit(quote, normalized)
      : new Promise((resolve) => window.setTimeout(() => resolve(applyFixtureCoupon(quote, normalized)), 160));
    apply.then((next) => {
      if (requestId !== benefitRequest.current || quoteRef.current !== sourceQuote) return;
      if (next) {
        const applied = next as CheckoutQuote;
        replaceQuote(applied);
        setQuoteInvalid(false);
        setStockUnavailable(false);
        preparationKey.current = null;
        setHasPreparationAttempt(false);
        setCouponMessage(applied.couponValidation?.valid === false
          ? applied.selectedBenefit?.type === "PROMOTION"
            ? "El cupón no aplicó; se conservó la promoción automática disponible."
            : "El cupón no aplicó y no hay otra promoción disponible para esta cesta."
          : applied.selectedBenefit?.type === "PROMOTION"
            ? "Cupón validado; se aplicó la promoción disponible para esta cesta."
            : applied.selectedBenefit?.type === "COUPON"
              ? "Cupón aplicado."
              : "Se evaluó la compra sin cupón.");
      } else setCouponMessage("Ese cupón no se puede aplicar a esta compra.");
    }).catch((error: unknown) => {
      if (requestId === benefitRequest.current && quoteRef.current === sourceQuote) {
        setCouponMessage(checkoutErrorMessage(error, "No se pudo validar el cupón."));
      }
    }).finally(() => {
      if (requestId === benefitRequest.current) setBusy(false);
    });
  }

  function removeCoupon() {
    if (!quote || quoteInvalid) return;
    const requestId = ++benefitRequest.current;
    const sourceQuote = quote;
    if (backendMockEnabled) {
      setBusy(true);
      checkoutApi.removeBenefit(quote).then((next) => {
        if (requestId !== benefitRequest.current || quoteRef.current !== sourceQuote) return;
        replaceQuote(next);
        preparationKey.current = null;
        setHasPreparationAttempt(false);
        setCoupon("");
        setCouponMessage(next.selectedBenefit?.type === "PROMOTION"
          ? "Cupón quitado; se conservó la promoción automática disponible."
          : "Se actualizó el resumen sin cupón.");
      }).catch((error: unknown) => {
        if (requestId === benefitRequest.current && quoteRef.current === sourceQuote) {
          setCouponMessage(checkoutErrorMessage(error, "No se pudo quitar el cupón."));
        }
      }).finally(() => { if (requestId === benefitRequest.current) setBusy(false); });
      return;
    }
    replaceQuote(removeFixtureCoupon(quote));
    preparationKey.current = null;
    setHasPreparationAttempt(false);
    setCoupon("");
    setCouponMessage("Se actualizó el resumen sin el cupón.");
  }

  function prepare() {
    if (!quote || readOnlyG6Quote || quote.sources?.benefits === "NOT_QUOTED" || quoteInvalid || expired || !consented || busy || preparationSubmitting.current) return;
    preparationSubmitting.current = true;
    setBusy(true);
    setNotice("");
    const existingPreparation = preparationKey.current;
    const key = existingPreparation?.quoteId === quote.quoteId &&
      existingPreparation.cartVersion === quote.cartVersion
      ? existingPreparation.key
      : crypto.randomUUID();
    preparationKey.current = { quoteId: quote.quoteId, cartVersion: quote.cartVersion, key };
    setHasPreparationAttempt(true);
    const attempt = ++preparationAttempt.current;
    const preparation = backendMockEnabled
      ? checkoutApi.prepare(quote.quoteId, quote.cartVersion, key)
      : new Promise<CheckoutOperation>((resolve) => window.setTimeout(() => resolve({
        checkoutOperationId: crypto.randomUUID(), state: "PREPARED", revalidatedAt: new Date().toISOString(),
        revalidationSource: "MOCK",
      }), 200));
    preparation.then((operation) => {
      if (attempt !== preparationAttempt.current) return;
      if (operation.state !== "PREPARED") throw new Error("PREPARATION_NOT_CONFIRMED");
      preparationKey.current = null;
      setHasPreparationAttempt(false);
      setOperationId(operation.checkoutOperationId);
      orderKey.current = null;
      setOrderSubmission("READY");
      const revalidationSource = operation.revalidationSource === "G6_REAL" ? "G6 (REAL)"
        : operation.revalidationSource === "G5_FIXTURE" ? "fixture G5"
          : operation.revalidationSource === "MOCK" ? "MOCK" : "no informada";
      const revalidatedTime = operation.revalidatedAt
        ? new Date(operation.revalidatedAt).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" })
        : null;
      setNotice(checkoutQaEnabled
        ? (revalidatedTime
          ? `Disponibilidad revalidada (${revalidationSource}) a las ${revalidatedTime}`
          : `Preparación completada; el backend no informó la fuente ni la hora de revalidación (${revalidationSource}).`)
        : "");
      setContactFieldErrors({});
      setContactErrorFocusRequest(0);
      setStep("order");
    }).catch((error: unknown) => {
      if (attempt !== preparationAttempt.current) return;
      if (error instanceof CheckoutApiError && error.status === 409 && ["REVALIDATION_CHANGED", "QUOTE_EXPIRED", "STOCK_NOT_AVAILABLE"].includes(error.code)) {
        preparationKey.current = null;
        setHasPreparationAttempt(false);
        setOperationId("");
        setConsented(false);
        setQuoteInvalid(true);
        setStockUnavailable(error.code === "STOCK_NOT_AVAILABLE");
        setStep("summary");
        setNotice("");
        return;
      }
      setNotice(checkoutErrorMessage(error, "No se pudo preparar la compra. Intenta actualizar el resumen."));
    }).finally(() => {
      if (attempt === preparationAttempt.current) {
        preparationSubmitting.current = false;
        setBusy(false);
      }
    });
  }

  function returnToSummaryDuringPreparation() {
    preparationAttempt.current += 1;
    preparationSubmitting.current = false;
    setBusy(false);
    setNotice("");
    setStep("summary");
  }

  function returnToSummaryWithInvalidQuote(failureCode: string, message: string) {
    preparationKey.current = null;
    setHasPreparationAttempt(false);
    setOperationId("");
    setConsented(false);
    orderKey.current = null;
    contactRef.current = null;
    setQuoteInvalid(true);
    setStockUnavailable(failureCode === "STOCK_NOT_AVAILABLE");
    setShippingPriceChange(null);
    setStep("summary");
    setOrderSubmission("READY");
    setNotice(message);
  }

  function finishVerifiedOrder(operation: CheckoutOperation) {
    if (isVerifiedPaidOperation(operation)) {
      setOrderId(operation.orderId);
      setVerifiedOrder(operation);
      setStep("confirmed");
      setNotice("");
      setOrderSubmission("READY");
      return true;
    }
    if (operation.state === "FAILED" && operation.failureCode && contextFailureCodes.has(operation.failureCode)) {
      returnToSummaryWithInvalidQuote(operation.failureCode, "");
      return true;
    }
    if (operation.orderState === "ANULADO" || operation.failureCode === "PAGO_NO_COMPLETADO") {
      setOrderSubmission("REJECTED");
      setNotice("La operación fue rechazada o anulada. No se mostrará como pedido pagado.");
      return true;
    }
    if (operation.state === "FAILED") {
      setOrderSubmission("REJECTED");
      setNotice("La operación no se completó y no fue confirmada como pagada.");
      return true;
    }
    setOrderSubmission("UNCERTAIN");
    setNotice(`El pedido aún no tiene un resultado final verificado. ${operation.retryAfterSeconds ? `Vuelve a verificar en ${operation.retryAfterSeconds} s. ` : ""}Consulta o reintenta la misma operación; no se creará otra.`);
    return false;
  }

  function submitBackendOrder(): Promise<void> {
    if (!operationId || !contactRef.current || !orderKey.current) return Promise.resolve();
    return checkoutApi.createOrder(operationId, contactRef.current, orderKey.current, shippingPriceChange?.shippingQuote.quotedAt)
      .then((operation) => { finishVerifiedOrder(operation); })
      .catch((error: unknown) => {
        if (error instanceof CheckoutApiError && error.status === 409 && error.code === "OPERATION_NOT_PREPARED") {
          setOrderSubmission("NOT_PREPARED");
          return;
        }
        if (error instanceof CheckoutApiError && error.code === "SHIPPING_PRICE_CHANGED") {
          setOrderSubmission("READY");
          if (error.shippingPriceChange) {
            setShippingPriceChange(error.shippingPriceChange);
            const currentQuote = quoteRef.current;
            if (currentQuote) replaceQuote({
              ...currentQuote,
              shipping: error.shippingPriceChange.shippingQuote.amount,
              estimatedDays: error.shippingPriceChange.shippingQuote.estimatedDays,
              total: error.shippingPriceChange.total.amount,
            });
            setNotice("");
          } else {
            setShippingPriceChange(null);
            setQuoteInvalid(true);
            setStep("summary");
            setNotice("La tarifa cambió. Actualiza el resumen para revisar el nuevo total antes de continuar.");
          }
          return;
        }
        if (error instanceof CheckoutApiError &&
            (error.code === "SHIPPING_ADDRESS_CHANGED" || error.code === "SHIPPING_QUOTE_CONTEXT_UNAVAILABLE")) {
          returnToSummaryWithInvalidQuote(error.code,
            checkoutErrorMessage(error, "La cotización dejó de ser válida. Actualiza el resumen antes de continuar."));
          return;
        }
        if (error instanceof CheckoutApiError && error.status === 400 && error.code === "CONTACT_VALIDATION_ERROR") {
          setOrderSubmission("READY");
          const fieldErrors = mapContactFieldErrors(error.fields);
          setContactFieldErrors(fieldErrors);
          if (Object.keys(fieldErrors).length > 0) {
            setContactErrorFocusRequest((request) => request + 1);
            setNotice("");
          } else {
            setNotice(checkoutErrorMessage(error, "Revisa los datos de contacto e inténtalo de nuevo."));
          }
          return;
        }
        setOrderSubmission("UNCERTAIN");
        const wait = error instanceof CheckoutApiError && error.retryAfterSeconds
          ? ` Espera ${error.retryAfterSeconds} s antes de verificar.`
          : "";
        setNotice(`${checkoutErrorMessage(error, "Resultado no confirmado. Verifica la operación original; no repitas con otra clave.")}${wait}`);
      });
  }

  function updateContact(nextContact: Contact, changedField: ContactField) {
    setContact(nextContact);
    setContactFieldErrors((current) => {
      if (!current[changedField]) return current;
      const nextErrors = { ...current };
      delete nextErrors[changedField];
      return nextErrors;
    });
  }

  function createOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!operationId || !quote || submitting.current || busy) return;
    submitting.current = true;
    orderKey.current ??= crypto.randomUUID();
    contactRef.current = contact;
    setBusy(true);
    setNotice("Estamos registrando tu pedido. La simulación de pago ocurre después de crear el pedido; no habrá cobro real.");
    if (backendMockEnabled) {
      setOrderSubmission("UNCERTAIN");
      void submitBackendOrder().finally(() => {
        submitting.current = false;
        setBusy(false);
      });
      return;
    }
    window.setTimeout(() => {
      setBusy(false);
      submitting.current = false;
      setOrderId(`PED-MOCK-${String(Date.now()).slice(-5)}`);
      setVerifiedOrder(null);
      setNotice("");
      setStep("confirmed");
    }, 350);
  }

  /** Reenvío explícito (clic de la persona) con la misma operación, el mismo contacto y la misma Idempotency-Key. */
  function recoverOriginalOperation() {
    if (!operationId || !contactRef.current || !orderKey.current || busy || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setRecoveryOffered(false);
    setNotice("Reintentando con la misma operación…");
    void submitBackendOrder().finally(() => {
      submitting.current = false;
      setBusy(false);
    });
  }

  function verifyOriginalOperation() {
    if (!operationId || orderSubmission !== "UNCERTAIN" || busy) return;
    // La recuperación explícita solo se ofrece si la última lectura la indica: cualquier otra respuesta o error la retira.
    setRecoveryOffered(false);
    setBusy(true);
    setNotice("Consultando la operación original…");
    if (backendMockEnabled) {
      checkoutApi.getOperation(operationId).then((operation) => {
        if (operation.state === "PREPARED") {
          setOrderSubmission("READY");
          setNotice("La operación está preparada. Puedes revisar o corregir tus datos de contacto y continuar.");
          return;
        }
        if (!finishVerifiedOrder(operation) && operation.state === "SUBMITTED" && operation.recoveryRequired) {
          // En modo BFF verificar es solo lectura: ningún POST implícito.
          if (checkoutBffEnabled) {
            setRecoveryOffered(true);
            setNotice("El resultado del pedido no está confirmado y la operación necesita recuperación. Conservamos tu operación original. Si decides reintentar, se envía con la misma operación y la misma clave; si el pedido ya existía, Ventas debe reconocerlo y no duplicarlo.");
            return undefined;
          }
          return submitBackendOrder();
        }
        return undefined;
      }).catch((error: unknown) => {
        if (error instanceof CheckoutApiError && error.code === "ORDER_NOT_SUBMITTED") {
          if (checkoutBffEnabled) {
            // La operación original nunca se registró: el reenvío lo decide la persona, con la misma operación y clave.
            setOrderSubmission("READY");
            setNotice("La operación original no llegó a registrarse. Puedes crear el pedido de nuevo: se conserva la misma operación y la misma clave.");
            return undefined;
          }
          return submitBackendOrder();
        }
        setNotice(checkoutErrorMessage(error, error instanceof CheckoutApiError && error.retryAfterSeconds
          ? `No se pudo verificar todavía. Vuelve a intentarlo en ${error.retryAfterSeconds} s; conservamos la operación original.`
          : "No se pudo verificar. Conservamos la operación original."));
        return undefined;
      }).finally(() => setBusy(false));
      return;
    }
    window.setTimeout(() => {
      setOrderId(`PED-MOCK-${String(Date.now()).slice(-5)}`);
      setVerifiedOrder(null);
      setOrderSubmission("READY");
      setBusy(false);
      setStep("confirmed");
    }, 250);
  }

  async function copyOrderCode() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("CLIPBOARD_UNAVAILABLE");
      await navigator.clipboard.writeText(orderId);
      setCopyMessage("Código de pedido copiado.");
    } catch {
      setCopyMessage("No pudimos copiarlo. Puedes seleccionar el código y copiarlo manualmente.");
    }
  }

  return (
    <main className="checkout-page container">
      <CheckoutProgress currentStep={currentProgressStep} completed={step === "confirmed"} />
      {step !== "confirmed" && <header className="checkout-heading">
        {checkoutQaEnabled && <p className="checkout-eyebrow">{quote?.sources?.pricing === "G6_REAL" && quote.sources.shipping === "NOT_QUOTED"
          ? "Precio y disponibilidad G6 (REAL) · dirección de prueba (MOCK) · solo lectura"
          : checkoutBffEnabled ? "Conectado al BFF · compra de homologación" : backendMockEnabled ? "Backend MOCK · entorno local" : "Fixtures locales"}</p>}
        <h1 ref={headingRef} tabIndex={-1}>{pageHeading}</h1>
        <p className="checkout-heading-description">{pageDescription}</p>
      </header>}
      {notice && step !== "order" && step !== "confirmed" && <p role="alert" className="checkout-error">{notice}</p>}
      {checkoutQaEnabled && !usesCurrentCart && !checkoutBffEnabled && step === "address" && <fieldset className="checkout-scenario-picker">
        <legend>Escenario local aislado</legend>
        <p>Solo simula carrito, cotización y beneficios; no prepara ni crea pedidos.</p>
        <label><input type="radio" name="checkout-scenario" checked={fixtureScenario === "default"}
          onChange={() => selectFixtureScenario("default")} /> Checkout local completo</label>
        <label><input type="radio" name="checkout-scenario" checked={fixtureScenario === "nike-pitch"}
          onChange={() => selectFixtureScenario("nike-pitch")} /> Nike Pitch · NIK-PITCH-05</label>
        <label><input type="radio" name="checkout-scenario" checked={fixtureScenario === "adidas-shorts"}
          onChange={() => selectFixtureScenario("adidas-shorts")} /> adidas Shorts · ADI-ENT22-AZU-M</label>
      </fieldset>}
      {step === "address" && <AddressStepContainer
        cartStatus={cartStatus}
        cartItems={cartSnapshot?.items ?? []}
        cartError={cartError}
        addressLoading={addressLoading}
        addressLoadError={addressLoadError}
        addressRequiresAuthentication={addressRequiresAuthentication}
        addresses={addresses}
        selectedId={selectedId}
        addingAddress={addingAddress}
        addressDraft={addressDraft}
        addressError={addressError}
        addressFieldErrors={addressFieldErrors}
        addressStatusMessage={addressStatusMessage}
        busy={busy}
        onRetryCart={retryCartLoad}
        onRetryAddresses={retryAddressLoad}
        onSelectAddress={(addressId) => { setSelectedId(addressId); invalidateQuote(); }}
        onAddressDraftChange={changeAddressDraft}
        onAddAddress={() => {
          setAddressDraft(emptyAddressDraft);
          setAddingAddress(true);
          setAddressError("");
          setAddressFieldErrors({});
          setAddressStatusMessage("");
        }}
        onCancelAddress={() => {
          setAddingAddress(false);
          setAddressDraft(emptyAddressDraft);
          setAddressError("");
          setAddressFieldErrors({});
          setAddressStatusMessage("");
        }}
        onSaveAddress={saveAddress}
        onContinue={continueToSummary}
      />}
      {step === "summary" && quote && <CheckoutQuoteContainer quote={quote} backendMockEnabled={backendMockEnabled} bff={checkoutBffEnabled}
        expired={expired} invalid={quoteInvalid} stockUnavailable={stockUnavailable}>
        <div className="checkout-summary-layout">
          <div className="checkout-summary-main">
            <CheckoutOrderSummary quote={quote} address={selectedAddress} cartItems={cartSnapshot?.items ?? []} />
            {quote.selectedBenefit && <SelectedBenefit benefit={quote.selectedBenefit} busy={busy} disabled={quoteInvalid}
              message="" onRemove={removeCoupon} />}
            {quote.sources?.benefits === "NOT_QUOTED"
              ? <p className="checkout-muted" role="note">Promociones no consultadas en esta prueba.</p>
              : <CouponForm value={coupon} busy={busy} disabled={quoteInvalid || expired}
                hint={checkoutQaEnabled && !backendMockEnabled ? "Prueba SAVE20 o DEPORTE20" : "Ingresa tu código promocional"}
                suggestedCodes={checkoutQaEnabled && !backendMockEnabled && !checkoutBffEnabled ? ["SAVE20", "DEPORTE20"] : undefined}
                message={couponMessage} onChange={setCoupon} onSubmit={applyCoupon} />}
            {!backendMockEnabled && fixtureScenario !== "default" &&
              <p role="status" className="checkout-scenario-note">Escenario de integración local: no se preparará ni creará ningún pedido.</p>}
          </div>
          <CheckoutTotalsSummary quote={quote} />
          <div className="checkout-actions checkout-summary-actions">
            <div className="checkout-summary-secondary-actions">
              {(expired || quoteInvalid) && <Button variant="secondary" onClick={refreshQuote} loading={busy}>Actualizar resumen</Button>}
              {stockUnavailable && <Link className="button button--secondary button--md" href="/carrito">Revisar carrito</Link>}
              <Button variant="tertiary" onClick={returnToAddress}>Volver a dirección</Button>
            </div>
            <Button onClick={() => { setConsented(false); setStep("prepare"); }}
              disabled={readOnlyG6Quote || quote.sources?.benefits === "NOT_QUOTED" || expired || quoteInvalid || busy || (!backendMockEnabled && fixtureScenario !== "default")}>
              {readOnlyG6Quote ? "Consulta solo lectura; compra deshabilitada" : quote.sources?.benefits === "NOT_QUOTED" ? "Compra deshabilitada en esta prueba" : "Continuar al pago simulado"}
            </Button>
          </div>
        </div>
      </CheckoutQuoteContainer>}
      {step === "prepare" && quote && <div className="checkout-step-layout">
        <PreparationOutcome consented={consented} busy={busy} expired={expired} quoteInvalid={quoteInvalid} hasPreparationAttempt={hasPreparationAttempt} onConsentChange={setConsented} onSubmit={prepare} onBack={returnToSummaryDuringPreparation} />
        <CheckoutSummaryAside quote={quote} address={selectedAddress} cartItems={cartSnapshot?.items ?? []} />
      </div>}
      {step === "order" && quote && <div className="checkout-step-layout">
        <section className="checkout-card" aria-labelledby="order-title">
          <h2 id="order-title">{orderNotPrepared ? "Operación no preparada" : "Datos de contacto"}</h2>
          <p>La simulación de pago ocurrirá después de crear el pedido. No habrá cobro real.</p>
          {shippingPriceChange && orderSubmission === "READY" && <p role="alert" className="checkout-error checkout-error-box">
            El costo de envío cambió{shippingPriceChange.previousShippingAmount === undefined ? "" :
              ` de ${formatCheckoutMoney(shippingPriceChange.previousShippingAmount)}`} a {formatCheckoutMoney(shippingPriceChange.shippingQuote.amount)}.
            Nuevo total: {formatCheckoutMoney(shippingPriceChange.total.amount)}. No se envió el pedido a Ventas; confirma el nuevo total para continuar.
          </p>}
          {orderNotPrepared ? <>
              <p role="alert" className="checkout-error">Esta operación ya no está preparada para crear el pedido. Revisa el resumen y vuelve a preparar el paso de pago simulado.</p>
              <div className="checkout-actions"><Button onClick={() => returnToSummaryWithInvalidQuote("OPERATION_NOT_PREPARED", "")}>Revisar resumen</Button></div>
            </> : orderSubmission === "UNCERTAIN" || orderSubmission === "REJECTED"
             ? <OrderSubmissionStatus state={orderSubmission} message={notice} busy={busy} onVerify={verifyOriginalOperation} onContinue={() => window.location.assign("/catalogo")} onRecover={checkoutBffEnabled && recoveryOffered ? recoverOriginalOperation : undefined} />
            : <>
              {notice && <p role="status" className="checkout-notice">{notice}</p>}
              <OrderCreationForm contact={contact} errors={contactFieldErrors} busy={busy}
                focusErrorRequest={contactErrorFocusRequest} onContactChange={updateContact}
                onSubmit={createOrder} onBack={() => { setShippingPriceChange(null); setStep("summary"); }}
                submitLabel={shippingPriceChange ? "Confirmar nuevo total y crear pedido" : undefined} />
            </>}
        </section>
        <CheckoutSummaryAside quote={quote} address={selectedAddress} cartItems={cartSnapshot?.items ?? []} />
      </div>}
      {step === "confirmed" && <OrderConfirmationContainer orderId={orderId} operationId={operationId} operation={verifiedOrder} quote={quote} cartItems={cartSnapshot?.items ?? []} backendMockEnabled={backendMockEnabled} bff={checkoutBffEnabled} copyMessage={copyMessage} onCopy={copyOrderCode} />}
    </main>
  );
}
