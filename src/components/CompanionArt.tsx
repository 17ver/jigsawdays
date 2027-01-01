import { useState } from 'react';
import { companionAsset, type Companion, type CompanionPose } from '../lib/companions';

/** The image is decorative; nearby text provides the meaningful feedback. */
export function CompanionArt({ friend, pose, size = 68 }: { friend: Companion; pose: CompanionPose; size?: number }) {
  const src = companionAsset(friend, pose);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (failedSrc === src) return null;
  return <img className="companion-art" src={src} alt="" width={size} height={size} decoding="async" onError={() => setFailedSrc(src)} />;
}
