import type { ReasonCatalog } from "./PostDeliveryFeedback";

export const deliveryReasons = {
  GOOD: [
    { code: "A_TIEMPO", label: "Llegó a tiempo" },
    { code: "BUEN_ESTADO", label: "Llegó en buen estado" },
    { code: "SEGUIMIENTO_CLARO", label: "El seguimiento fue claro" },
  ],
  REGULAR: [
    { code: "MEJORAR_PLAZO", label: "La entrega podría ser más rápida" },
    { code: "MEJORAR_EMPAQUE", label: "El empaque podría mejorar" },
    { code: "MEJORAR_SEGUIMIENTO", label: "El seguimiento podría ser más claro" },
  ],
  BAD: [
    { code: "RETRASO", label: "Llegó tarde" },
    { code: "NO_RECIBIDO", label: "Figura como entregado, pero no lo recibí" },
    { code: "DANADO", label: "Llegó dañado" },
    { code: "PRODUCTO_INCORRECTO", label: "Recibí un producto incorrecto" },
    { code: "PEDIDO_INCOMPLETO", label: "Faltó un producto" },
    { code: "OTRO", label: "Otro motivo" },
  ],
} satisfies ReasonCatalog;
