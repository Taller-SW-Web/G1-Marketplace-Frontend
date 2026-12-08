type OrderEmailNoticeProps = {
  orderConfirmed: boolean;
};

export function OrderEmailNotice({ orderConfirmed }: OrderEmailNoticeProps) {
  if (!orderConfirmed) return null;

  // F-034 exposes no delivery status or authorized recipient in the checkout response:
  // the copy only promises future processing, never delivery.
  return (
    <div className="checkout-email-notice" role="note">
      <div>
        <p className="checkout-email-notice-title">Confirmación por correo</p>
        <p>Te enviaremos una confirmación al correo registrado.</p>
      </div>
    </div>
  );
}
