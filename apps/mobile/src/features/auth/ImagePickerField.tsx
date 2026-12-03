import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import type { PickedImage } from "@api/form";
import { useTheme } from "@theme";
import { Button, Icon, ImageViewer, Text, toast } from "@ui";

const MAX_BYTES = 5 * 1024 * 1024; // matches the API's image limit

interface Props {
  label: string;
  hint?: string;
  value: PickedImage | null;
  onChange: (img: PickedImage | null) => void;
  error?: string;
  /** Prefer the camera (selfie/profile photo). */
  camera?: boolean;
}

const toPicked = (a: ImagePicker.ImagePickerAsset, fallback: string): PickedImage => {
  const ext = a.mimeType === "image/png" ? "png" : "jpg";
  return { uri: a.uri, name: a.fileName ?? `${fallback}.${ext}`, type: a.mimeType ?? "image/jpeg", size: a.fileSize };
};

export function ImagePickerField({ label, hint, value, onChange, error, camera = true }: Props) {
  const t = useTheme();
  const [zoom, setZoom] = useState(false);

  const accept = (res: ImagePicker.ImagePickerResult) => {
    const asset = res.canceled ? null : res.assets[0];
    if (!asset) return;
    if (asset.fileSize && asset.fileSize > MAX_BYTES) return toast.error("Image too large", { message: "Choose a picture under 5 MB." });
    onChange(toPicked(asset, label.toLowerCase().replace(/\W+/g, "-")));
  };

  const fromLibrary = async () => {
    // No permission request: the system photo picker (iOS PHPicker, Android photo picker) hands over only the picked
    // file. Asking first would also fail on Android 13+, where the storage permissions are blocked in app.config.ts.
    accept(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7, allowsEditing: false }));
  };
  const fromCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return toast.error("Camera permission needed", { message: "Allow camera access in Settings to take a photo." });
    accept(await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.7 }));
  };

  return (
    <View style={{ gap: t.spacing.sm }}>
      <Text variant="labelLarge">{label}</Text>
      {hint && <Text variant="bodySmall" color="textSecondary">{hint}</Text>}
      {value ? (
        <Animated.View entering={FadeIn} style={{ borderRadius: t.radius.lg, overflow: "hidden", borderWidth: 1, borderColor: t.colors.border }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`View ${label} full size`} onPress={() => setZoom(true)}><Image source={{ uri: value.uri }} style={{ width: "100%", height: 180 }} contentFit="cover" /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${label}`} onPress={() => onChange(null)} style={{ position: "absolute", top: 8, right: 8, width: 36, height: 36, borderRadius: 18, backgroundColor: t.colors.overlay, alignItems: "center", justifyContent: "center" }}>
            <Icon name="close" size={20} color="#fff" />
          </Pressable>
        </Animated.View>
      ) : (
        <View style={{ flexDirection: "row", gap: t.spacing.sm }}>
          {camera && <View style={{ flex: 1 }}><Button label="Take photo" leftIcon="camera-outline" variant="outline" size="sm" onPress={fromCamera} /></View>}
          <View style={{ flex: 1 }}><Button label="Choose file" leftIcon="image-outline" variant="outline" size="sm" onPress={fromLibrary} /></View>
        </View>
      )}
      {error && <Text variant="bodySmall" color="errorText" accessibilityLiveRegion="polite">{error}</Text>}
      <ImageViewer uri={zoom && value ? value.uri : null} label={label} onClose={() => setZoom(false)} />
    </View>
  );
}
