// Horarios vigentes desde el 15 de junio de 2026 (transcritos de las tablas oficiales).
const VIGENCIA = '15 de junio de 2026';

const HORARIOS = {
  'dichato-concepcion': {
    corto: 'Dichato → Conce',
    titulo: 'Dichato → Concepción',
    origen: 'Manuel Montt, Dichato',
    origenCorto: 'Dichato',
    destino: 'Concepción',
    laboral: [
      '06:02', '06:17', '06:31', '06:45', '07:00', '07:20', '07:41', '08:09', '08:39',
      '09:14', '09:44', '10:26', '11:32', '12:29', '13:24', '14:24', '15:14', '16:19',
      '16:49', '17:24', '17:54', '18:26', '18:50', '19:14', '19:56'
    ],
    sabado: [
      '07:30', '08:26', '09:22', '10:25', '11:21', '12:17', '13:20', '14:30', '15:42',
      '16:30', '17:34', '18:34', '19:44'
    ],
    domingo: [
      '08:20', '09:24', '10:38', '11:23', '11:59', '12:44', '13:29', '14:34', '15:44',
      '16:34', '17:24', '18:08', '19:34'
    ]
  },
  'concepcion-dichato': {
    corto: 'Conce → Dichato',
    titulo: 'Concepción → Dichato',
    origen: 'Terminal Rodríguez, Concepción',
    origenCorto: 'Concepción',
    destino: 'Dichato',
    laboral: [
      '07:12', '07:42', '08:28', '09:20', '10:15', '11:12', '12:24', '13:24', '14:30',
      '15:00', '15:25', '15:50', '16:28', '16:48', '17:08', '17:33', '17:57', '18:22',
      '18:54', '19:35', '20:24'
    ],
    sabado: [
      '08:17', '09:23', '10:19', '11:22', '12:25', '13:28', '14:10', '14:59', '15:44',
      '16:32', '17:44', '18:50', '19:40'
    ],
    domingo: [
      '07:35', '08:50', '09:50', '10:50', '11:36', '12:39', '13:42', '14:27', '15:12',
      '15:48', '16:45', '17:55', '18:45', '19:35'
    ]
  }
};

// Recorrido aproximado (Ruta 150) desde Dichato hasta Concepción.
// Se usa para estimar en qué punto del camino estás y cuándo pasa la micro.
const RUTA = [
  { nombre: 'Dichato (Manuel Montt)', lat: -36.5478, lng: -72.9339, parada: true },
  { lat: -36.5640, lng: -72.9395 },
  { lat: -36.5850, lng: -72.9450 },
  { nombre: 'Tomé', lat: -36.6175, lng: -72.9555, parada: true },
  { nombre: 'Bellavista', lat: -36.6330, lng: -72.9640, parada: true },
  { lat: -36.6560, lng: -72.9700 },
  { lat: -36.6850, lng: -72.9790 },
  { nombre: 'Lirquén', lat: -36.7110, lng: -72.9760, parada: true },
  { nombre: 'Penco', lat: -36.7390, lng: -72.9930, parada: true },
  { nombre: 'Cosmito', lat: -36.7600, lng: -73.0080, parada: true },
  { lat: -36.7850, lng: -73.0250 },
  { lat: -36.8050, lng: -73.0370 },
  { nombre: 'Concepción (Terminal Rodríguez)', lat: -36.8222, lng: -73.0452, parada: true }
];

// Feriados en Chile (usan el horario de domingo y festivos).
const FESTIVOS = {
  '2026-01-01': 'Año Nuevo',
  '2026-04-03': 'Viernes Santo',
  '2026-04-04': 'Sábado Santo',
  '2026-05-01': 'Día del Trabajo',
  '2026-05-21': 'Glorias Navales',
  '2026-06-21': 'Día de los Pueblos Indígenas',
  '2026-06-29': 'San Pedro y San Pablo',
  '2026-07-16': 'Virgen del Carmen',
  '2026-08-15': 'Asunción de la Virgen',
  '2026-09-18': 'Independencia Nacional',
  '2026-09-19': 'Glorias del Ejército',
  '2026-10-12': 'Encuentro de Dos Mundos',
  '2026-10-31': 'Iglesias Evangélicas',
  '2026-11-01': 'Todos los Santos',
  '2026-12-08': 'Inmaculada Concepción',
  '2026-12-25': 'Navidad',
  '2027-01-01': 'Año Nuevo',
  '2027-03-26': 'Viernes Santo',
  '2027-03-27': 'Sábado Santo',
  '2027-05-01': 'Día del Trabajo',
  '2027-05-21': 'Glorias Navales',
  '2027-06-21': 'Día de los Pueblos Indígenas',
  '2027-06-28': 'San Pedro y San Pablo',
  '2027-07-16': 'Virgen del Carmen',
  '2027-08-15': 'Asunción de la Virgen',
  '2027-09-18': 'Independencia Nacional',
  '2027-09-19': 'Glorias del Ejército',
  '2027-10-11': 'Encuentro de Dos Mundos',
  '2027-10-31': 'Iglesias Evangélicas',
  '2027-11-01': 'Todos los Santos',
  '2027-12-08': 'Inmaculada Concepción',
  '2027-12-25': 'Navidad'
};
