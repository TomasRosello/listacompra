# La compra

Web estática para mantener los productos habituales, productos ocasionales, una estimación de compra y la lista para el supermercado. GitHub Pages aloja la web; Firebase Realtime Database sincroniza los datos entre dispositivos.

## Configurar Firebase

1. Crea un proyecto en [Firebase Console](https://console.firebase.google.com/) y registra una aplicación web.
2. En **Authentication → Sign-in method**, habilita **Anonymous**.
3. En **Realtime Database**, crea una base de datos y copia su URL.
4. En la pestaña **Rules** de Realtime Database, sustituye las reglas por el contenido de [`firebase-rules.json`](./firebase-rules.json) y publícalas.
5. Copia los valores de configuración de la aplicación web en [`firebase-config.js`](./firebase-config.js). Sustituye todos los valores `YOUR_...`; la URL de la base de datos debe ser exactamente la proporcionada por Firebase.

La configuración web de Firebase se incluye en el código del navegador y no es una contraseña. Las reglas solo permiten acceder a una lista con un identificador aleatorio de 128 bits, y exigen autenticación anónima. El enlace para compartir contiene ese identificador: compártelo únicamente con las personas que deban acceder. Cualquier persona que tenga el enlace podrá editar esa lista.

## Publicar en GitHub Pages

1. Sube estos archivos a la rama `main` de un repositorio de GitHub.
2. En **Settings → Pages → Build and deployment**, elige **GitHub Actions** como origen.
3. El flujo de [`deploy.yml`](./.github/workflows/deploy.yml) publicará la web al subir cambios a `main`. La URL aparecerá en **Settings → Pages** y en la ejecución del flujo.
4. Abre la web, espera a que aparezca **Sincronizado** y pulsa **Compartir**. Envía el enlace copiado al otro móvil; al abrirlo se unirá a la misma lista.

Si Firebase no está configurado o no hay conexión, la web sigue funcionando con una copia local en ese dispositivo. Para sincronizar, ambos móviles deben abrir el enlace compartido con conexión a internet.

## Uso

- **Habituales:** guarda productos, el umbral de aviso y las unidades disponibles por compra, con su fecha. Usa **Usar 1** para descontar una unidad de la compra más antigua o **Registrar compra** para añadir un nuevo lote.
- **Ocasionales:** mantén un catálogo de productos que compras de vez en cuando.
- **Preparar:** revisa los avisos de poco stock, añádelos a la estimación y ajusta cantidades. También puedes incluir productos ocasionales y productos nuevos.
- **Mi lista:** pulsa **Crear lista de compra**, marca los productos habituales que hayas comprado y usa **Confirmar compra** para sumar sus unidades al stock con la fecha de hoy. Los productos ya confirmados no se vuelven a sumar.
