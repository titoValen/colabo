import ProfileAvatar from "@components/profile/ProfileAvatar";
import GroupsIcon from "@/assets/icons/groups.svg";
import TasksIcon from "@/assets/icons/tasks-sidebar.svg";
import EventsIcon from "@/assets/icons/events.svg";

export default function ProfileSummary({
  name,
  seed,
  blobatarShape,
  avatarColor,
  avatarStyle,
  summary,
  loading,
  error,
}) {
  const stats = [
    { label: "Grupos", icon: GroupsIcon, value: summary?.groups?.total },
    {
      label: "Tareas completadas",
      icon: TasksIcon,
      value: summary?.commitments?.completed,
    },
    {
      label: "Próximos eventos",
      icon: EventsIcon,
      value: summary?.upcoming_events,
    },
  ];
  const show = (value) => (loading || error || value == null ? "—" : value);

  return (
    <section className="profile-card profile-summary" aria-busy={loading}>
      <div className="profile-summary-header">
        <ProfileAvatar
          name={name}
          seed={seed}
          shape={blobatarShape}
          color={avatarColor}
          style={avatarStyle}
          size="lg"
        />

        <div className="profile-summary-info">
          <h2 className="profile-summary-name">{name}</h2>
          <span className="profile-plan-badge">Plan gratuito</span>
        </div>
      </div>
      <ul className="profile-stats">
        {stats.map(({ label, icon, value }) => (
          <li key={label} className="profile-stat">
            <img src={icon} alt="" />
            <strong>{show(value)}</strong>
            <span>{label}</span>
          </li>
        ))}
      </ul>
      {error && (
        <p className="profile-summary-error" role="alert">
          No se pudo cargar el resumen.
        </p>
      )}
    </section>
  );
}
