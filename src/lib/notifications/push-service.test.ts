import { expect, test } from "vitest";
import { isPushService } from "./push-service";

test.each([
  "https://fcm.googleapis.com/fcm/send/abc",
  "https://updates.push.services.mozilla.com/wpush/v2/abc",
  "https://web.push.apple.com/abc",
  "https://wns2-bl2p.notify.windows.com/w/?token=abc",
])("accepts %s", (endpoint) => expect(isPushService(endpoint)).toBe(true));

test.each([
  "http://fcm.googleapis.com/fcm/send/abc",
  "https://10.0.0.5:8443/admin",
  "https://169.254.169.254/latest/meta-data/",
  "https://fcm.googleapis.com.evil.test/x",
  "https://evilpush.apple.com.attacker.test/x",
  "https://localhost/x",
])("refuses %s", (endpoint) => expect(isPushService(endpoint)).toBe(false));
