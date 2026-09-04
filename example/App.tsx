import React, { useState } from "react";
import { Button, Image, ScrollView, Text, View } from "react-native";
import { Metadata } from "@obsidian_north/nexa-metadata";

export default function App() {
  const [result, setResult] = useState<any>(null);
  const [artworkUri, setArtworkUri] = useState<string | null>(null);

  const uri = "file:///storage/emulated/0/Music/Legends.mp3";
  const uris = [
    "file:///storage/emulated/0/Music/Legends.mp3",
    "file:///storage/emulated/0/Movies/trailer.mp4",
    "file:///storage/emulated/0/DCIM/photo.jpg",
  ];

  async function handleDetect() {
    setResult(await Metadata.detect(uri));
  }
  async function handleRead() {
    const r = await Metadata.read(uri);
    setResult(r);
    if ((r as any).artwork?.[0]?.uri) setArtworkUri((r as any).artwork[0].uri);
  }
  async function handleScan() {
    // §36 Library scan: fast → SQLite → full on open
    const { results, errors } = await Metadata.scan(uris, { concurrency: 4 });
    setResult({ scanned: results.length, errors: errors.length, sample: results[0] });
  }
  async function handleComplete() {
    setResult(await Metadata.read(uri, { mode: "complete", includeRaw: true }));
  }
  async function handleLyrics() {
    setResult(await Metadata.lyrics(uri));
  }
  async function handleCompare() {
    const a = await Metadata.read(uris[0], { mode: "fast" });
    const b = await Metadata.read(uris[0], { mode: "fast" });
    setResult(Metadata.compare(a, b));
  }
  async function handleHash() {
    setResult({ sha256: await Metadata.hash(uri, { algorithm: "sha256", limitBytes: 1024 * 1024 }) });
  }
  async function handleExtract() {
    setArtworkUri(await Metadata.extractArtwork(uri, { maxSize: 512 }));
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 20 }}>
      <Text style={{ fontSize: 22, fontWeight: "700" }}>Nexa Metadata Example</Text>
      <Text style={{ opacity: 0.7, marginBottom: 16 }}>Scan fast → complete on open (§35/§36). Magic-byte safe.</Text>

      <View style={{ gap: 8, marginBottom: 16 }}>
        <Button title="Detect (magic+extension)" onPress={handleDetect} />
        <Button title="Scan (fast, 3 files)" onPress={handleScan} />
        <Button title="Read complete" onPress={handleComplete} />
        <Button title="Lyrics (USLT/SYLT)" onPress={handleLyrics} />
        <Button title="Compare (duplicate check)" onPress={handleCompare} />
        <Button title="Hash (sha256 1MB)" onPress={handleHash} />
        <Button title="Extract artwork → file://" onPress={handleExtract} />
      </View>

      {artworkUri && <Image source={{ uri: artworkUri }} style={{ width: 200, height: 200, borderRadius: 12, marginBottom: 16 }} />}

      {result && (
        <View style={{ backgroundColor: "#111", padding: 12, borderRadius: 8 }}>
          <Text style={{ color: "#0f0", fontFamily: "monospace", fontSize: 12 }}>{JSON.stringify(result, null, 2)}</Text>
        </View>
      )}

      <Text style={{ marginTop: 16, opacity: 0.6, fontSize: 12 }}>
        Capabilities: {JSON.stringify(Metadata.capabilities().audio.mp3)} — sanitize: Metadata.sanitize(uri, {'{'}preset:'privacy'{'}'}) §30
      </Text>
    </ScrollView>
  );
}
