export default function StatCard({ icon: Icon, label, value }) {
  return <article><Icon /><span>{label}</span><strong>{value ?? "-"}</strong></article>;
}
