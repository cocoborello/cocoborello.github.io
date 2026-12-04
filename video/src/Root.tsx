import React from "react";
import { Composition } from "remotion";
import { ResumenSemanal, DURACION } from "./ResumenSemanal";
import { Spot, duracion, FPS } from "../spots/Spot";

export const Root: React.FC = () => (
  <>
    <Composition id="ResumenSemanal" component={ResumenSemanal} durationInFrames={DURACION} fps={30} width={1080} height={1920} />
    {/* spot para pauta paga (YouTube Shorts): npx remotion render src/index.ts Spot-s4 out/spot-s4.mp4 */}
    <Composition id="Spot-s4" component={Spot} defaultProps={{ id: "s4" }} durationInFrames={duracion("s4")} fps={FPS} width={1080} height={1920} />
    {/* la misma idea sin locución, con noticias, indicadores y fundamentales: Spot-s5 */}
    <Composition id="Spot-s5" component={Spot} defaultProps={{ id: "s5" }} durationInFrames={duracion("s5")} fps={FPS} width={1080} height={1920} />
  </>
);
