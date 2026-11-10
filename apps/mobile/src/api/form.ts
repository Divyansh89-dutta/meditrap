import { Platform } from "react-native";

export interface PickedImage {
  uri: string;
  name: string;
  type: string;
  size?: number;
}

type Scalar = string | number | boolean | null | undefined;

/** Builds multipart bodies. React Native wants `{uri,name,type}` parts; the web preview needs real Blobs. */
export async function toFormData(fields: Record<string, Scalar>, files: Record<string, PickedImage | null | undefined> = {}): Promise<FormData> {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v !== undefined && v !== null && v !== "") fd.append(k, String(v));
  for (const [k, f] of Object.entries(files)) {
    if (!f) continue;
    if (Platform.OS === "web") fd.append(k, await (await fetch(f.uri)).blob(), f.name);
    else fd.append(k, { uri: f.uri, name: f.name, type: f.type } as unknown as Blob);
  }
  return fd;
}

export const multipart = { headers: { "Content-Type": "multipart/form-data" }, timeout: 90_000 } as const;
