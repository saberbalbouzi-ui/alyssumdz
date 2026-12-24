# متجه توقيع الجهاز (Device HMAC) — SIGNING-VECTOR

العقد: `X-Signature = hex(HMAC-SHA256(secret, timestamp + "." + nonce + "." + sha256hex(body)))`
على بايتات الجسم الدقيقة المرسَلة (UTF-8). للطلبات بلا جسم (مثل `GET /v1/device/config`) يُستعمل جسم فارغ
(`sha256hex("") = e3b0c442…b855`) — **افتراض يجب أن يؤكده الخادم**.

| الحقل | القيمة |
|---|---|
| secret | `s3cr3t-key` |
| X-Timestamp | `1760000000` |
| X-Nonce | `00112233445566778899aabbccddeeff` |
| body | `{"events":[]}` |
| sha256hex(body) | `24de1c4a19c43ad41b013f13dcd858c17b0daa7f33a53f19913e5b11366d1c2e` |
| signing string | `1760000000.00112233445566778899aabbccddeeff.24de1c4a19c43ad41b013f13dcd858c17b0daa7f33a53f19913e5b11366d1c2e` |
| **X-Signature** | `6162a9931d0b62eb31cb90f0f66da0db84a118fb94fbfa2a8c182fc4e0809a7b` |

القيم محسوبة بـ Node:
```
node -e 'const c=require("crypto");const b=`{"events":[]}`;const h=c.createHash("sha256").update(b).digest("hex");
console.log(h, c.createHmac("sha256","s3cr3t-key").update("1760000000.00112233445566778899aabbccddeeff."+h).digest("hex"))'
```

## متجه eid (خاص بالتطبيق)
`eid = UUID(sha256("sabyor-verify-eid-v1|" + notificationKey + "|" + postTimeMs)[0..16])` مع ضبط version=5 وvariant=RFC4122.

- notificationKey = `0|com.google.android.apps.messaging|1234|null|10100`، postTimeMs = `1760000000000`
- eid = `815800dd-a957-5869-84c1-b26ecc3c03c3`

مثبتة في: `app/src/test/.../RequestSignerTest.kt` و`EventFactoryTest.kt` و`tools/verify-vectors.mjs`.
