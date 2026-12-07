-- ============================================================================
-- DentalCare · Migración de la Fase D (integración frontend ↔ backend ↔ MySQL)
-- Se aplica SOBRE una base dentalcare_bd que ya tiene la v2 (o la base actual del
-- equipo). Es IDEMPOTENTE: se puede ejecutar varias veces sin duplicar nada.
--
--   mysql -u root -p dentalcare_bd < database/migracion_fase_d.sql
--
-- Documentación de cada cambio: database/CAMBIOS.md (B-11 y B-12).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- B-11 · Catálogo FDI completo de piezas dentales (odontograma, RF-PAC-04)
-- La v1 traía solo 6 piezas en `diente` y `odontograma.id_diente` es llave
-- foránea: no se podía registrar un hallazgo en la pieza 17 ni en una temporal.
-- Se cargan las 52 piezas: 32 permanentes (11–48) y 20 temporales (51–85),
-- las mismas que acepta el odontograma del frontend.
-- INSERT IGNORE deja intactas las 6 que ya existían y permite ejecutar este
-- bloque solo, aunque la migración v1 → v2 ya se hubiera aplicado antes.
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO `diente` (`id_diente`, `numero_fdi`, `nombre_diente`, `cuadrante`, `tipo_denticion`, `imagen_url`) VALUES
(11, 11, 'Incisivo Central Superior Derecho', 1, 'PERMANENTE', NULL),
(12, 12, 'Incisivo Lateral Superior Derecho', 1, 'PERMANENTE', NULL),
(13, 13, 'Canino Superior Derecho', 1, 'PERMANENTE', NULL),
(14, 14, 'Primer Premolar Superior Derecho', 1, 'PERMANENTE', NULL),
(15, 15, 'Segundo Premolar Superior Derecho', 1, 'PERMANENTE', NULL),
(16, 16, 'Primer Molar Superior Derecho', 1, 'PERMANENTE', NULL),
(17, 17, 'Segundo Molar Superior Derecho', 1, 'PERMANENTE', NULL),
(18, 18, 'Tercer Molar Superior Derecho', 1, 'PERMANENTE', NULL),
(21, 21, 'Incisivo Central Superior Izquierdo', 2, 'PERMANENTE', NULL),
(22, 22, 'Incisivo Lateral Superior Izquierdo', 2, 'PERMANENTE', NULL),
(23, 23, 'Canino Superior Izquierdo', 2, 'PERMANENTE', NULL),
(24, 24, 'Primer Premolar Superior Izquierdo', 2, 'PERMANENTE', NULL),
(25, 25, 'Segundo Premolar Superior Izquierdo', 2, 'PERMANENTE', NULL),
(26, 26, 'Primer Molar Superior Izquierdo', 2, 'PERMANENTE', NULL),
(27, 27, 'Segundo Molar Superior Izquierdo', 2, 'PERMANENTE', NULL),
(28, 28, 'Tercer Molar Superior Izquierdo', 2, 'PERMANENTE', NULL),
(31, 31, 'Incisivo Central Inferior Izquierdo', 3, 'PERMANENTE', NULL),
(32, 32, 'Incisivo Lateral Inferior Izquierdo', 3, 'PERMANENTE', NULL),
(33, 33, 'Canino Inferior Izquierdo', 3, 'PERMANENTE', NULL),
(34, 34, 'Primer Premolar Inferior Izquierdo', 3, 'PERMANENTE', NULL),
(35, 35, 'Segundo Premolar Inferior Izquierdo', 3, 'PERMANENTE', NULL),
(36, 36, 'Primer Molar Inferior Izquierdo', 3, 'PERMANENTE', NULL),
(37, 37, 'Segundo Molar Inferior Izquierdo', 3, 'PERMANENTE', NULL),
(38, 38, 'Tercer Molar Inferior Izquierdo', 3, 'PERMANENTE', NULL),
(41, 41, 'Incisivo Central Inferior Derecho', 4, 'PERMANENTE', NULL),
(42, 42, 'Incisivo Lateral Inferior Derecho', 4, 'PERMANENTE', NULL),
(43, 43, 'Canino Inferior Derecho', 4, 'PERMANENTE', NULL),
(44, 44, 'Primer Premolar Inferior Derecho', 4, 'PERMANENTE', NULL),
(45, 45, 'Segundo Premolar Inferior Derecho', 4, 'PERMANENTE', NULL),
(46, 46, 'Primer Molar Inferior Derecho', 4, 'PERMANENTE', NULL),
(47, 47, 'Segundo Molar Inferior Derecho', 4, 'PERMANENTE', NULL),
(48, 48, 'Tercer Molar Inferior Derecho', 4, 'PERMANENTE', NULL),
(51, 51, 'Incisivo Central Temporal Superior Derecho', 5, 'TEMPORAL', NULL),
(52, 52, 'Incisivo Lateral Temporal Superior Derecho', 5, 'TEMPORAL', NULL),
(53, 53, 'Canino Temporal Superior Derecho', 5, 'TEMPORAL', NULL),
(54, 54, 'Primer Molar Temporal Superior Derecho', 5, 'TEMPORAL', NULL),
(55, 55, 'Segundo Molar Temporal Superior Derecho', 5, 'TEMPORAL', NULL),
(61, 61, 'Incisivo Central Temporal Superior Izquierdo', 6, 'TEMPORAL', NULL),
(62, 62, 'Incisivo Lateral Temporal Superior Izquierdo', 6, 'TEMPORAL', NULL),
(63, 63, 'Canino Temporal Superior Izquierdo', 6, 'TEMPORAL', NULL),
(64, 64, 'Primer Molar Temporal Superior Izquierdo', 6, 'TEMPORAL', NULL),
(65, 65, 'Segundo Molar Temporal Superior Izquierdo', 6, 'TEMPORAL', NULL),
(71, 71, 'Incisivo Central Temporal Inferior Izquierdo', 7, 'TEMPORAL', NULL),
(72, 72, 'Incisivo Lateral Temporal Inferior Izquierdo', 7, 'TEMPORAL', NULL),
(73, 73, 'Canino Temporal Inferior Izquierdo', 7, 'TEMPORAL', NULL),
(74, 74, 'Primer Molar Temporal Inferior Izquierdo', 7, 'TEMPORAL', NULL),
(75, 75, 'Segundo Molar Temporal Inferior Izquierdo', 7, 'TEMPORAL', NULL),
(81, 81, 'Incisivo Central Temporal Inferior Derecho', 8, 'TEMPORAL', NULL),
(82, 82, 'Incisivo Lateral Temporal Inferior Derecho', 8, 'TEMPORAL', NULL),
(83, 83, 'Canino Temporal Inferior Derecho', 8, 'TEMPORAL', NULL),
(84, 84, 'Primer Molar Temporal Inferior Derecho', 8, 'TEMPORAL', NULL),
(85, 85, 'Segundo Molar Temporal Inferior Derecho', 8, 'TEMPORAL', NULL);

-- ----------------------------------------------------------------------------
-- B-12 · Solicitudes de valoración de la landing (index.html, sin sesión)
-- Antes se guardaban en memoria del servidor y se perdían al reiniciarlo.
-- No son citas: aún no tienen odontólogo ni hora. Recepción llama al paciente
-- y, si acepta, agenda la cita real (POST /api/citas, con RN-02).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `solicitud_web` (
  `id_solicitud` int NOT NULL AUTO_INCREMENT,
  `nombre` varchar(100) NOT NULL,
  `telefono` varchar(20) NOT NULL,
  `fecha_preferida` date NOT NULL,
  `especialidad` varchar(50) NOT NULL,
  `sede` varchar(50) NOT NULL,
  `estado` varchar(20) NOT NULL DEFAULT 'PENDIENTE_LLAMADA',
  `fecha_creacion` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_solicitud`),
  KEY `idx_solicitud_estado` (`estado`),
  CONSTRAINT `chk_solicitud_estado` CHECK (`estado` IN ('PENDIENTE_LLAMADA', 'AGENDADA', 'DESCARTADA'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
