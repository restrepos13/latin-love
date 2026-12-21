import { authenticator } from "otplib";

// ±30s de tolerancia sobre el reloj del teléfono — sin esto, un desfase real
// (común) se ve idéntico a un código mal tecleado. Configurado acá, en un
// solo lugar, para que todo el código de 2FA importe este módulo en vez de
// `otplib` directamente y nunca corra con el default (window: 0).
authenticator.options = { window: 1 };

export { authenticator };
