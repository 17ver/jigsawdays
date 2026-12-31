// สลิปจำลองสำหรับทดสอบ: ไม่ติดต่อ SlipOK ไม่ใช้โควตา ไม่มีเงินจริง
// "ภาพสลิป" คือไฟล์ที่ข้างในเป็น JSON คำตอบที่อยากให้ SlipOK ตอบ
const TEST_HOSTS = ['fbahhwksbrweteydvpfn.supabase.co', '127.0.0.1', 'localhost'];

export function mockAllowed(supabaseUrl: string, flag: string | undefined): boolean {
  if (flag !== 'on') return false;
  try {
    return TEST_HOSTS.includes(new URL(supabaseUrl).hostname);
  } catch {
    return false;
  }
}

export async function mockSlipOk(_url: string | URL | Request, init?: RequestInit): Promise<Response> {
  const f = (init?.body as FormData).get('files');
  const text = f instanceof Blob ? await f.text() : '';
  try {
    return Response.json(JSON.parse(text));
  } catch {
    return Response.json({ code: 1007, message: 'mock: not a slip' });
  }
}
