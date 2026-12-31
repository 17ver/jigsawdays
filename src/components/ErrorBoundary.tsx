import { Component, type ReactNode } from 'react';
import { refreshAppFiles, reloadOnce } from '../lib/recover';

// ถ้ามีอะไรพังระหว่างแสดงผล ไม่ปล่อยให้เป็นจอว่าง (หมอนัท 2026-12-17)
// - ส่วนใหญ่เกิดหลังอัปเดตแอป → โหลดใหม่เองหนึ่งครั้ง ผู้ใช้ไม่ต้องทำอะไร
// - ถ้าโหลดใหม่แล้วยังพัง → แสดงข้อความ + ปุ่มโหลดใหม่ และย้ำว่าข้อมูลไม่หาย
type State = { failed: boolean; reloading: boolean };

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false, reloading: false };
  private error: unknown;

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
    this.error = error;
    this.setState({ reloading: reloadOnce(error) });
  }

  /** ขอไฟล์ของแอปจากเว็บใหม่ก่อน แล้วค่อยโหลดหน้าใหม่ (โหลดหน้าใหม่เฉย ๆ อาจได้ไฟล์เสียที่เบราว์เซอร์จำไว้) */
  private retry = () => {
    this.setState({ reloading: true });
    void refreshAppFiles(this.error)
      .catch(() => undefined)
      .then(() => window.location.reload());
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="app">
        <main className="page">
          <div className="card recover-card" role="alert">
            {this.state.reloading ? (
              <p className="card-title">กำลังโหลดแอปรุ่นล่าสุด…</p>
            ) : (
              <>
                <p className="card-title">แอปสะดุดนิดหน่อย</p>
                <p>แตะปุ่มด้านล่างเพื่อโหลดแอปใหม่ ข้อมูลนิสัยและไดอารี่ของคุณยังอยู่ครบในเครื่อง</p>
                <button type="button" className="primary-btn" onClick={this.retry}>
                  โหลดแอปใหม่
                </button>
              </>
            )}
          </div>
        </main>
      </div>
    );
  }
}
