# Especificación de Seguridad Firestore · CasaSur Hotel RRHH 2027

## 1. Invariantes de Datos
1. Solo el **Propietario (Owner)** verificado (`pannoandresmario@gmail.com` con `email_verified == true` o `ownerId == request.auth.uid`) puede crear/eliminar el calendario, cambiar `shareLinkEnabled` y administrar la lista de miembros RBAC.
2. Ningún usuario puede auto-asignarse un rol privilegiado ni modificar su propio documento en `members/{memberId}`.
3. Los **Administradores / Editores** (`editor`) pueden crear, editar, mover y eliminar cualquier evento y comentario, pero no gestionar permisos de miembros ni eliminar el calendario.
4. Los **Colaboradores de Área** (`contributor`) pueden leer todo el calendario, editar únicamente los campos operativos/checklist de eventos asignados a su sector/nombre, y agregar comentarios; no pueden eliminar eventos ni modificar permisos.
5. Los **Comentaristas** (`commenter`) pueden leer todos los eventos y agregar/eliminar sus propios comentarios; no pueden crear, editar ni eliminar eventos.
6. Los **Lectores** (`viewer`) y el **enlace interno de solo lectura** (únicamente cuando `shareLinkEnabled == true`) solo tienen acceso de lectura a eventos y comentarios, sin exponer correos de miembros (PII).
7. Todas las marcas de tiempo (`createdAt`, `updatedAt`) se validan estrictamente con `request.time`.
8. Todas las claves de documento (`calendarId`, `memberId`, `eventId`, `commentId`) cumplen `^[a-zA-Z0-9_\-]+$` y longitud máxima de 128 caracteres.

## 2. Payloads Adversarios ("Dirty Dozen")
1. **Spoof de correo no verificado**: `request.auth.token.email = "pannoandresmario@gmail.com"`, `email_verified = false` intentando modificar `members`. → DENEGADO.
2. **Escalada de rol**: Un `viewer` enviando `role: "owner"` en `calendars/casasur-2027/members/mi_correo`. → DENEGADO.
3. **Campo fantasma (Shadow Field)**: Un `editor` creando un evento con `isAdmin: true`. → DENEGADO por `keys().hasOnly(...)`.
4. **Inyección de ID inválido**: `eventId = "evento/../../../admin"` o > 128 chars. → DENEGADO por `isValidId()`.
5. **Lectura PII de miembros por no-admin**: Un `viewer` intentando listar `/calendars/casasur-2027/members`. → DENEGADO.
6. **Falsificación de autor en comentario**: Un `commenter` creando comentario con `authorId: "otro_uid"`. → DENEGADO.
7. **Timestamp falso**: Un `editor` enviando `createdAt` en el pasado en lugar de `request.time`. → DENEGADO.
8. **Mutación de campo inmutable**: Un `editor` intentando cambiar `createdBy` o `createdAt` en un evento. → DENEGADO.
9. **Borrado por Colaborador de Área**: Un `contributor` ejecutando `delete` sobre un evento. → DENEGADO.
10. **Desbordamiento de lista / payload**: Enviando `checklist` con 100 elementos o `title` de 5000 caracteres. → DENEGADO.
11. **Lectura externa cuando `shareLinkEnabled == false`**: Usuario anónimo intentando leer `/events`. → DENEGADO.
12. **Edición de evento ajeno por Colaborador**: Un `contributor` del sector `"Housekeeping"` editando un evento asignado a `"Recepción"`. → DENEGADO.
