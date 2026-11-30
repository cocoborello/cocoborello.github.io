import React from "react";
import { Composition } from "remotion";
import { ResumenSemanal, DURACION } from "./ResumenSemanal";

export const Root: React.FC = () => (
  <Composition id="ResumenSemanal" component={ResumenSemanal} durationInFrames={DURACION} fps={30} width={1080} height={1920} />
);
