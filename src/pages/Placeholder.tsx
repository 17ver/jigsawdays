export function Placeholder({ title, text }: { title: string; text: string }) {
  return (
    <section>
      <header className="page-head">
        <h1>{title}</h1>
      </header>
      <div className="card placeholder">
        <p>{text}</p>
      </div>
    </section>
  );
}
