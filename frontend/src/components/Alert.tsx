interface Props {
  type?: "error" | "success" | "info";
  message: string;
}

export default function Alert({ type = "error", message }: Props) {
  if (!message) return null;
  const styles = {
    error: "bg-red-50 text-red-700 border-red-200",
    success: "bg-green-50 text-green-700 border-green-200",
    info: "bg-sky-50 text-sky-700 border-sky-200",
  };
  return (
    <div role={type === "error" ? "alert" : "status"} className={`mb-4 rounded-md border p-3 text-sm ${styles[type]}`}>
      {message}
    </div>
  );
}
