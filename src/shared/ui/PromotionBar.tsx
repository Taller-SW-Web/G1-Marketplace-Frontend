export function PromotionBar({ message }: { message?: string }) {
  if (!message?.trim()) return null;
  return (
    <div className="h5-shell-promotion">
      <p>{message}</p>
    </div>
  );
}
