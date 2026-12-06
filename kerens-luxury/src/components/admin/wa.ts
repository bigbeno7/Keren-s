/** WhatsApp deep link to a customer (Israeli numbers → 972…). */
export function waTo(phone: string, text: string) {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("0")) d = "972" + d.slice(1);
  return d ? `https://wa.me/${d}?text=${encodeURIComponent(text)}` : null;
}
