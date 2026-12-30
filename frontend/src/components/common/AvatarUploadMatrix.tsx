import './avatar-upload-matrix.css';

export const AvatarUploadMatrix = ({ active }: { active: boolean }) => {
  if (!active) return null;

  return (
    <div className="avatar-upload-matrix" aria-hidden="true">
      {Array.from({ length: 64 }, (_, index) => (
        <span className="avatar-upload-matrix__cell" key={index} style={{ '--cell-index': index } as React.CSSProperties} />
      ))}
    </div>
  );
};
