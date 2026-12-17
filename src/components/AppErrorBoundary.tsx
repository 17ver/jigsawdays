import { Component, type ReactNode } from 'react';
import { isChunkLoadError, recoverFromStaleApp, reloadToLatest } from '../lib/staleApp';

type State = { error: unknown; reloading: boolean };

/**
 * ไม่ให้แอปเหลือหน้าว่างเมื่อมีอะไรพัง (หมอนัท 2026-12-17)
 * - ไฟล์แอปรุ่นเก่าหาย (หลังอัปเดต) → โหลดรุ่นล่าสุดให้เอง 1 ครั้ง ระหว่างนั้นขึ้น "กำลังอัปเดตแอป…"
 * - อย่างอื่น หรือโหลดใหม่แล้วยังพัง → ขึ้นข้อความ + ปุ่ม "โหลดแอปใหม่" และบอกว่าข้อมูลยังอยู่ครบ
 */
export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, reloading: false };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error };
  }

  componentDidCatch(error: unknown) {
    if (isChunkLoadError(error) && recoverFromStaleApp()) this.setState({ reloading: true });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="app">
        <main className="page app-error" role="alert">
          {this.state.reloading ? (
            <>
              <h1>กำลังอัปเดตแอป…</h1>
              <p>มีแอปรุ่นใหม่ กำลังเปิดให้ใหม่สักครู่</p>
            </>
          ) : (
            <>
              <h1>เปิดหน้านี้ไม่สำเร็จ</h1>
              <p>ข้อมูลนิสัยและไดอารี่ของคุณยังอยู่ครบในเครื่อง แตะปุ่มด้านล่างเพื่อเปิดแอปใหม่</p>
              <button
                type="button"
                className="primary-btn"
                onClick={() => {
                  this.setState({ reloading: true });
                  void reloadToLatest();
                }}
              >
                โหลดแอปใหม่
              </button>
            </>
          )}
        </main>
      </div>
    );
  }
}
