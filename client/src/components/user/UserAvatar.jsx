export function getInitials(user) {
  const fullName = `${user.first_name || ""} ${user.last_name || ""}`.trim();
  const nameParts = (fullName || user.username || "")
    .split(/[\s._-]+/)
    .filter(Boolean);
  if (!nameParts.length) return "?";
  if (nameParts.length > 1) {
    return `${nameParts[0][0]}${nameParts[1][0]}`.toUpperCase();
  }
  return nameParts[0].slice(0, 2).toUpperCase();
}

export default function UserAvatar({ user, size = "small", className = "" }) {
  return (
    <span
      className={`user-initials user-initials-${size} ${className}`.trim()}
      aria-hidden="true"
    >
      {getInitials(user)}
    </span>
  );
}
