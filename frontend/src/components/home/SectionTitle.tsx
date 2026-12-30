type SectionTitleProps = {
  title: string;
};

export const SectionTitle = ({ title }: SectionTitleProps) => (
  <div className="section-title">
    <img src="/assets/compass-icon.svg" alt="" />
    <h2>{title}</h2>
  </div>
);
