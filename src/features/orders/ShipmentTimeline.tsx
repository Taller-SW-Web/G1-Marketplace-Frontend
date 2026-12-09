import type { OrderTracking, TrackingMilestone } from "./types";

const stages: Record<string, string> = {
  CREADO: "Creado", PAGADO: "Pagado", EN_PREPARACION: "En preparación", PREPARANDO: "En preparación",
  DESPACHADO: "Despachado", EN_RUTA: "En tránsito", EN_CAMINO: "En camino", EN_TRANSITO: "En tránsito",
  ENTREGADO: "Entregado", ANULADO: "Anulado", CANCELADO: "Cancelado", ASIGNADO: "Asignado a repartidor",
  PENDIENTE_ASIGNACION: "En centro de despacho", FALLIDO: "No entregado", DEVUELTO_A_ORIGEN: "Devuelto al origen",
  PROGRAMADO: "Programado", REPROGRAMADO: "Reprogramado", INCIDENCIA: "Incidencia",
};

export function shipmentStage(state: string) {
  return state.trim().toUpperCase();
}

export function shipmentLabel(state: string, label?: string) {
  const stage = shipmentStage(state);
  return stages[stage] ?? label ?? stage.replaceAll("_", " ");
}

export function isShipmentInTransit(state: string) {
  return ["DESPACHADO", "EN_RUTA", "EN_CAMINO", "EN_TRANSITO"].includes(shipmentStage(state));
}

export function shipmentTone(state: string) {
  const stage = shipmentStage(state);
  if (stage === "ENTREGADO") return "delivered";
  if (stage === "FALLIDO") return "failed";
  if (stage === "DEVUELTO_A_ORIGEN") return "returned";
  if (["ANULADO", "CANCELADO"].includes(stage)) return "cancelled";
  return isShipmentInTransit(state) ? "transit" : "neutral";
}

export function TrackingIcon({ name, className }: { name: string; className?: string }) {
  return <img className={className ? "tracking-icon " + className : "tracking-icon"} src={"/images/shipment-tracking/" + name + ".svg"} alt="" />;
}

const milestoneTime = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Lima" });

const logisticsTime = new Intl.DateTimeFormat("es-PE", {
  day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/Lima",
});

type TimelineEvent = Omit<TrackingMilestone, "at"> & { at?: string };

export function ShipmentTimeline({ state, stateLabel, milestones, orderMilestones = [] }: Pick<OrderTracking, "state" | "stateLabel" | "milestones" | "orderMilestones">) {
  const stage = shipmentStage(state);
  const tone = shipmentTone(state);
  const logistics = Boolean(stateLabel);
  const formatTime = logistics ? logisticsTime : milestoneTime;
  const unique = new Map<string, TrackingMilestone>();
  for (const event of [...orderMilestones, ...milestones]) {
    unique.set(shipmentStage(event.state) + ":" + Date.parse(event.at), event);
  }
  const events: TimelineEvent[] = [...unique.values()].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const latest = events.at(-1);
  // G2 can publish the current state before its new milestone is available.
  // A matching milestone before another state is historical, even if the code repeats.
  let active = latest && (shipmentStage(latest.state) === stage ||
    (!logistics && isShipmentInTransit(stage) && isShipmentInTransit(latest.state))) ? events.length - 1 : -1;
  if (active === -1) {
    active = events.length;
    events.push({ state, label: stateLabel });
  }
  const showPending = !logistics && tone === "transit" && !events.some((event) => shipmentStage(event.state) === "ENTREGADO");
  return <section className="order-detail-section tracking-timeline" aria-labelledby="tracking-history">
    <h2 id="tracking-history">Historial de despacho</h2>
    <ol className={logistics ? "tracking-events tracking-events--logistics" : "tracking-events"}>
      {events.map((event, index) => {
        const current = index === active;
        const eventTone = shipmentTone(event.state);
        const marker = eventTone === "failed" ? "milestone-failed" : eventTone === "returned" ? "milestone-returned"
          : logistics ? "milestone-complete" : current && tone === "transit" ? "truck" : "completed";
        return <li key={shipmentStage(event.state) + ":" + (event.at ?? "current")}
          className={current ? "tracking-event--active tracking-event--" + tone : "tracking-event--complete"}
          aria-current={current ? "step" : undefined}>
          <span className="tracking-event__marker" aria-hidden="true"><TrackingIcon name={marker} /></span>
          <div className="tracking-event__content">
            <strong>{shipmentLabel(event.state, event.label)}</strong>
            {current && <span className="tracking-event__label">Actual</span>}
            {event.at && <time dateTime={event.at}>{formatTime.format(new Date(event.at))}</time>}
          </div>
        </li>;
      })}
      {showPending && <li className="tracking-event--pending">
        <span className="tracking-event__marker" aria-hidden="true"><TrackingIcon name="pending" /></span>
        <div className="tracking-event__content"><strong>Entregado</strong><small>Pendiente</small></div>
      </li>}
    </ol>
  </section>;
}
