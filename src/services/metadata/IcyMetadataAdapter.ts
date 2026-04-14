import { parseTrackMetadata } from "../../lib/metadata";
import type { Station } from "../../types/radio";
import type { MetadataAdapter, MetadataCallbacks } from "./types";

const STREAM_TITLE_PATTERN = /StreamTitle='([^']*)'/i;

export class IcyMetadataAdapter implements MetadataAdapter {
  readonly id = "icy";

  async connect(station: Station, callbacks: MetadataCallbacks) {
    const controller = new AbortController();

    try {
      const response = await fetch(resolveMetadataUrl(station.streamUrl), {
        cache: "no-store",
        headers: {
          "Icy-MetaData": "1",
        },
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        controller.abort();
        return null;
      }

      const metadataIntervalValue = response.headers.get("icy-metaint");
      const metadataInterval = Number.parseInt(metadataIntervalValue ?? "", 10);

      if (!Number.isFinite(metadataInterval) || metadataInterval <= 0) {
        controller.abort();
        return null;
      }

      callbacks.onStateChange("loading");

      const reader = response.body.getReader();
      void this.consumeStream(reader, metadataInterval, controller.signal, callbacks);

      return () => {
        controller.abort();
        void reader.cancel().catch(() => undefined);
      };
    } catch {
      controller.abort();
      return null;
    }
  }

  private async consumeStream(
    reader: ReadableStreamDefaultReader<Uint8Array>,
    metadataInterval: number,
    signal: AbortSignal,
    callbacks: MetadataCallbacks,
  ) {
    let pending = new Uint8Array(0);
    let bytesUntilMetadata = metadataInterval;
    let lastStreamTitle = "";

    try {
      while (!signal.aborted) {
        const { done, value } = await reader.read();

        if (done || !value) {
          break;
        }

        pending = concatUint8Arrays(pending, value);
        let cursor = 0;

        while (cursor < pending.length) {
          if (bytesUntilMetadata > 0) {
            const bytesToConsume = Math.min(bytesUntilMetadata, pending.length - cursor);
            cursor += bytesToConsume;
            bytesUntilMetadata -= bytesToConsume;

            if (bytesUntilMetadata > 0) {
              continue;
            }
          }

          if (pending.length - cursor < 1) {
            break;
          }

          const metadataLength = pending[cursor] * 16;

          if (pending.length - cursor - 1 < metadataLength) {
            break;
          }

          cursor += 1;

          const metadataBytes = pending.slice(cursor, cursor + metadataLength);
          cursor += metadataLength;
          bytesUntilMetadata = metadataInterval;

          if (metadataLength === 0) {
            continue;
          }

          const metadataPayload = decodeMetadataChunk(metadataBytes);
          const rawStreamTitle = STREAM_TITLE_PATTERN.exec(metadataPayload)?.[1]?.trim();

          if (!rawStreamTitle || rawStreamTitle === lastStreamTitle) {
            continue;
          }

          lastStreamTitle = rawStreamTitle;
          callbacks.onMetadata(parseTrackMetadata(rawStreamTitle));
          callbacks.onStateChange("live");
        }

        pending = pending.slice(cursor);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }

      callbacks.onUnavailable("Metadata is temporarily unavailable.");
    }
  }
}

function resolveMetadataUrl(streamUrl: string) {
  if (!import.meta.env.DEV) {
    return streamUrl;
  }

  const parsedUrl = new URL(streamUrl);

  if (parsedUrl.origin === "https://radio.neshanmap.ir") {
    return `/__radio_proxy${parsedUrl.pathname}`;
  }

  return streamUrl;
}

function decodeMetadataChunk(chunk: Uint8Array) {
  const sanitizedChunk = chunk.filter((value) => value !== 0);
  return new TextDecoder("utf-8").decode(sanitizedChunk).trim();
}

function concatUint8Arrays(left: Uint8Array, right: Uint8Array) {
  const merged = new Uint8Array(left.length + right.length);
  merged.set(left);
  merged.set(right, left.length);
  return merged;
}
