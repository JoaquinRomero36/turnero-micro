(() => {
  "use strict";

  document.documentElement.classList.add("js");

  /* =======================================================
     Enlaces de venta / contacto
     Cambiá estas dos URLs cuando tengas tu canal de venta.
     ======================================================= */

  const GITHUB_URL = "https://github.com/JoaquinRomero36/turnero-micro";
  const CONTACT_URL = `${GITHUB_URL}/issues/new?title=${encodeURIComponent(
    "Consulta por Turnero",
  )}&body=${encodeURIComponent(
    "Hola, quiero información para comprar Turnero.\n\nTipo de negocio:\nCantidad de equipos:\n",
  )}`;

  document.querySelectorAll('[data-link="github"]').forEach((link) => {
    link.href = GITHUB_URL;
  });

  document.querySelectorAll('[data-link="contact"]').forEach((link) => {
    link.href = CONTACT_URL;
  });

  const year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  /* =======================================================
     Navegación y animaciones de la landing
     ======================================================= */

  const header = document.querySelector(".site-header");
  const nav = document.getElementById("site-nav");
  const navToggle = document.getElementById("nav-toggle");

  function setNav(open) {
    if (!nav || !navToggle) return;
    nav.classList.toggle("is-open", open);
    navToggle.setAttribute("aria-expanded", String(open));
    navToggle.setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
  }

  if (navToggle && nav) {
    navToggle.addEventListener("click", () => {
      setNav(!nav.classList.contains("is-open"));
    });

    nav.addEventListener("click", (event) => {
      if (event.target.closest("a")) setNav(false);
    });

    document.addEventListener("click", (event) => {
      if (!nav.classList.contains("is-open")) return;
      if (nav.contains(event.target) || navToggle.contains(event.target)) return;
      setNav(false);
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") setNav(false);
    });
  }

  if (header) {
    const updateHeader = () => {
      header.classList.toggle("is-scrolled", window.scrollY > 8);
    };
    updateHeader();
    window.addEventListener("scroll", updateHeader, { passive: true });
  }

  const revealElements = document.querySelectorAll(".reveal");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (reduceMotion || !("IntersectionObserver" in window)) {
    revealElements.forEach((element) => element.classList.add("is-visible"));
  } else {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
    );

    revealElements.forEach((element) => revealObserver.observe(element));
  }

  /* =======================================================
     Demo del turnero
     Todo vive en memoria: no hay localStorage ni cookies.
     ======================================================= */

  const DIAS_CORTOS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
  const DIAS_LARGOS = [
    "lunes",
    "martes",
    "miércoles",
    "jueves",
    "viernes",
    "sábado",
    "domingo",
  ];
  const MESES = [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
  ];
  const MESES_CORTOS = [
    "ene",
    "feb",
    "mar",
    "abr",
    "may",
    "jun",
    "jul",
    "ago",
    "sep",
    "oct",
    "nov",
    "dic",
  ];

  const ESTADOS = {
    pendiente: { etiqueta: "Pendiente", clase: "status-pendiente" },
    confirmado: { etiqueta: "Confirmado", clase: "status-confirmado" },
    atendido: { etiqueta: "Atendido", clase: "status-atendido" },
    cancelado: { etiqueta: "Cancelado", clase: "status-cancelado" },
    ausente: { etiqueta: "Ausente", clase: "status-ausente" },
  };
  const ESTADOS_CALENDARIO = ["pendiente", "confirmado", "atendido", "ausente"];

  const PROFESIONALES_BASE = [
    {
      id: 1,
      nombre: "Ana Torres",
      rol: "Colorista",
      inicio: "09:00",
      fin: "19:00",
      color: "#4a4dea",
    },
    {
      id: 2,
      nombre: "Bruno Díaz",
      rol: "Barbero",
      inicio: "10:00",
      fin: "20:00",
      color: "#d65b53",
    },
    {
      id: 3,
      nombre: "Carla Ruiz",
      rol: "Esteticista",
      inicio: "09:30",
      fin: "18:30",
      color: "#21894c",
    },
  ];

  const SERVICIOS_BASE = [
    { id: 1, nombre: "Corte", duracion: 30 },
    { id: 2, nombre: "Color", duracion: 90 },
    { id: 3, nombre: "Brushing", duracion: 45 },
    { id: 4, nombre: "Manicura", duracion: 60 },
    { id: 5, nombre: "Consulta", duracion: 30 },
  ];

  const CLIENTES_BASE = [
    { id: 1, nombre: "Sofía Méndez", telefono: "11 5555 0101" },
    { id: 2, nombre: "Mateo Ríos", telefono: "11 5555 0102" },
    { id: 3, nombre: "Valentina Paz", telefono: "11 5555 0103" },
    { id: 4, nombre: "Lucía Ferrer", telefono: "11 5555 0104" },
    { id: 5, nombre: "Camila Soto", telefono: "11 5555 0105" },
    { id: 6, nombre: "Nicolás Vega", telefono: "11 5555 0106" },
    { id: 7, nombre: "Martina Gil", telefono: "11 5555 0107" },
    { id: 8, nombre: "Agustín Rey", telefono: "11 5555 0108" },
    { id: 9, nombre: "Paula Benítez", telefono: "11 5555 0109" },
  ];

  const demoRange = document.getElementById("demo-range");
  const demoCalendar = document.getElementById("demo-calendar");
  const demoDayTitle = document.getElementById("demo-day-title");
  const demoDaySummary = document.getElementById("demo-day-summary");
  const demoDayList = document.getElementById("demo-day-list");
  const demoPrev = document.getElementById("demo-prev");
  const demoNext = document.getElementById("demo-next");
  const demoToday = document.getElementById("demo-today");
  const demoNew = document.getElementById("demo-new");
  const demoNewDay = document.getElementById("demo-new-day");
  const demoReset = document.getElementById("demo-reset");
  const demoToast = document.getElementById("demo-toast");

  const turnoDialog = document.getElementById("turno-dialog");
  const turnoForm = document.getElementById("turno-form");
  const turnoTitle = document.getElementById("turno-title");
  const turnoSubmit = document.getElementById("turno-submit");
  const turnoFecha = document.getElementById("turno-fecha");
  const turnoHora = document.getElementById("turno-hora");
  const turnoCliente = document.getElementById("turno-cliente");
  const turnoProfesional = document.getElementById("turno-profesional");
  const turnoServicio = document.getElementById("turno-servicio");
  const turnoNotas = document.getElementById("turno-notas");
  const turnoNuevoNombre = document.getElementById("turno-nuevo-nombre");
  const turnoNuevoTelefono = document.getElementById("turno-nuevo-telefono");
  const nuevoCliente = document.getElementById("nuevo-cliente");
  const turnoAviso = document.getElementById("turno-aviso");
  const turnoError = document.getElementById("turno-error");

  const cancelDialog = document.getElementById("cancel-dialog");
  const cancelForm = document.getElementById("cancel-form");
  const cancelCopy = document.getElementById("cancel-copy");
  const cancelMotivo = document.getElementById("cancel-motivo");
  const cancelError = document.getElementById("cancel-error");

  let toastTimer = null;
  let state = crearEstadoInicial();

  function pad(numero) {
    return String(numero).padStart(2, "0");
  }

  function fechaISO(fecha) {
    return `${fecha.getFullYear()}-${pad(fecha.getMonth() + 1)}-${pad(fecha.getDate())}`;
  }

  function hoyISO() {
    return fechaISO(new Date());
  }

  function parsear(fecha) {
    const [anio, mes, dia] = fecha.split("-").map(Number);
    return new Date(anio, mes - 1, dia);
  }

  function sumarDias(fecha, dias) {
    const resultado = parsear(fecha);
    resultado.setDate(resultado.getDate() + dias);
    return fechaISO(resultado);
  }

  function lunesDe(fecha) {
    const dia = parsear(fecha);
    const desplazamiento = (dia.getDay() + 6) % 7;
    return sumarDias(fecha, -desplazamiento);
  }

  function fechaLarga(fecha) {
    const dia = parsear(fecha);
    const nombre = DIAS_LARGOS[(dia.getDay() + 6) % 7];
    return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)}, ${dia.getDate()} de ${
      MESES[dia.getMonth()]
    }`;
  }

  function rangoCorto(inicio) {
    const fin = sumarDias(inicio, 6);
    const desde = parsear(inicio);
    const hasta = parsear(fin);
    const mesDesde = MESES_CORTOS[desde.getMonth()];
    const mesHasta = MESES_CORTOS[hasta.getMonth()];

    if (
      desde.getMonth() !== hasta.getMonth() ||
      desde.getFullYear() !== hasta.getFullYear()
    ) {
      return `${desde.getDate()} ${mesDesde}–${hasta.getDate()} ${mesHasta}`;
    }

    return `${desde.getDate()}–${hasta.getDate()} ${mesDesde}`;
  }

  function mesesDelRango(desde, hasta) {
    const vistos = new Set();
    const nombres = [];
    let actual = desde;

    while (actual <= hasta) {
      const fecha = parsear(actual);
      const clave = `${fecha.getFullYear()}-${fecha.getMonth()}`;
      if (!vistos.has(clave)) {
        vistos.add(clave);
        const mes = MESES[fecha.getMonth()];
        nombres.push(`${mes.charAt(0).toUpperCase()}${mes.slice(1)} ${fecha.getFullYear()}`);
      }
      actual = sumarDias(actual, 1);
    }

    return nombres.join(" – ");
  }

  function minutos(hora) {
    const [horas, mins] = hora.split(":").map(Number);
    return horas * 60 + mins;
  }

  function seSolapan(inicioA, duracionA, inicioB, duracionB) {
    const a = minutos(inicioA);
    const b = minutos(inicioB);
    return a < b + duracionB && b < a + duracionA;
  }

  function siguienteId(lista) {
    return lista.reduce((maximo, item) => Math.max(maximo, item.id), 0) + 1;
  }

  function esc(texto) {
    return String(texto ?? "").replace(/[&<>"']/g, (caracter) => {
      const reemplazos = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      };
      return reemplazos[caracter];
    });
  }

  function buscarCliente(id) {
    return state.clientes.find((cliente) => cliente.id === Number(id));
  }

  function buscarProfesional(id) {
    return state.profesionales.find((profesional) => profesional.id === Number(id));
  }

  function buscarServicio(id) {
    return state.servicios.find((servicio) => servicio.id === Number(id));
  }

  function duracionServicio(id) {
    const servicio = buscarServicio(id);
    return servicio ? servicio.duracion : 30;
  }

  function crearTurnosBase() {
    const hoy = hoyISO();

    return [
      {
        id: 1,
        fecha: hoy,
        hora: "09:00",
        clienteId: 1,
        profesionalId: 1,
        servicioId: 2,
        estado: "atendido",
        motivo: null,
        notas: "Color de raíz.",
      },
      {
        id: 2,
        fecha: hoy,
        hora: "10:30",
        clienteId: 2,
        profesionalId: 2,
        servicioId: 1,
        estado: "confirmado",
        motivo: null,
        notas: "",
      },
      {
        id: 3,
        fecha: hoy,
        hora: "12:00",
        clienteId: 3,
        profesionalId: 1,
        servicioId: 3,
        estado: "pendiente",
        motivo: null,
        notas: "Prefiere secado suave.",
      },
      {
        id: 4,
        fecha: hoy,
        hora: "14:00",
        clienteId: 4,
        profesionalId: 3,
        servicioId: 4,
        estado: "ausente",
        motivo: null,
        notas: "",
      },
      {
        id: 5,
        fecha: hoy,
        hora: "16:00",
        clienteId: 5,
        profesionalId: 2,
        servicioId: 1,
        estado: "pendiente",
        motivo: null,
        notas: "",
      },
      {
        id: 6,
        fecha: hoy,
        hora: "17:30",
        clienteId: 6,
        profesionalId: 1,
        servicioId: 2,
        estado: "cancelado",
        motivo: "La clienta pidió reprogramar.",
        notas: "",
      },
      {
        id: 7,
        fecha: sumarDias(hoy, 1),
        hora: "09:30",
        clienteId: 7,
        profesionalId: 3,
        servicioId: 5,
        estado: "confirmado",
        motivo: null,
        notas: "",
      },
      {
        id: 8,
        fecha: sumarDias(hoy, 2),
        hora: "15:00",
        clienteId: 8,
        profesionalId: 2,
        servicioId: 1,
        estado: "pendiente",
        motivo: null,
        notas: "",
      },
      {
        id: 9,
        fecha: sumarDias(hoy, 4),
        hora: "11:00",
        clienteId: 9,
        profesionalId: 1,
        servicioId: 3,
        estado: "pendiente",
        motivo: null,
        notas: "",
      },
      {
        id: 10,
        fecha: sumarDias(hoy, 8),
        hora: "10:00",
        clienteId: 1,
        profesionalId: 1,
        servicioId: 2,
        estado: "confirmado",
        motivo: null,
        notas: "",
      },
    ];
  }

  function crearEstadoInicial() {
    const hoy = hoyISO();

    return {
      inicioSemana: lunesDe(hoy),
      seleccionada: hoy,
      turnos: crearTurnosBase(),
      clientes: CLIENTES_BASE.map((cliente) => ({ ...cliente })),
      profesionales: PROFESIONALES_BASE.map((profesional) => ({ ...profesional })),
      servicios: SERVICIOS_BASE.map((servicio) => ({ ...servicio })),
      editandoId: null,
      cancelandoId: null,
    };
  }

  function agruparTurnos() {
    const porFecha = new Map();

    for (const turno of state.turnos) {
      const lista = porFecha.get(turno.fecha);
      if (lista) lista.push(turno);
      else porFecha.set(turno.fecha, [turno]);
    }

    return porFecha;
  }

  function renderCalendar() {
    const desde = state.inicioSemana;
    const hasta = sumarDias(desde, 34);
    const hoy = hoyISO();
    const porFecha = agruparTurnos();

    demoRange.textContent = mesesDelRango(desde, hasta);

    let html = `<div class="cal-head"><span class="cal-spacer"></span>${DIAS_CORTOS.map(
      (dia) => `<span>${dia}</span>`,
    ).join("")}</div>`;

    for (let semana = 0; semana < 5; semana += 1) {
      const inicio = sumarDias(desde, semana * 7);
      html += `<div class="cal-row">`;
      html += `<button type="button" class="cal-week" data-week="${inicio}" title="Seleccionar la semana del ${esc(
        fechaLarga(inicio),
      )}"><span>Semana</span><strong>${rangoCorto(inicio)}</strong></button>`;

      for (let indice = 0; indice < 7; indice += 1) {
        const fecha = sumarDias(inicio, indice);
        const dia = parsear(fecha);
        const turnosDelDia = porFecha.get(fecha) || [];
        const activos = turnosDelDia.filter((turno) => turno.estado !== "cancelado");
        const conteo = {};

        activos.forEach((turno) => {
          conteo[turno.estado] = (conteo[turno.estado] || 0) + 1;
        });

        const puntos = ESTADOS_CALENDARIO.filter((estado) => conteo[estado] > 0)
          .map((estado) => `<i class="dot dot-${estado}"></i>`)
          .join("");
        const cantidad = activos.length
          ? `<span class="cal-count">${activos.length}</span>`
          : "";
        const mostrarMes =
          fecha === desde || dia.getDate() === 1
            ? `<span class="cal-month">${MESES_CORTOS[dia.getMonth()]}</span>`
            : "";
        const clases = ["cal-day"];
        if (fecha === hoy) clases.push("is-today");
        if (fecha === state.seleccionada) clases.push("is-selected");

        const etiqueta =
          activos.length === 0
            ? "sin turnos"
            : `${activos.length} turno${activos.length === 1 ? "" : "s"}`;

        html += `<button type="button" class="${clases.join(
          " ",
        )}" data-date="${fecha}" aria-label="${esc(
          `${fechaLarga(fecha)}: ${etiqueta}`,
        )}"${fecha === hoy ? ' aria-current="date"' : ""}>`;
        html += `<span class="cal-day-top"><span class="cal-day-num">${dia.getDate()}</span>`;
        if (fecha === hoy) html += `<span class="cal-today">Hoy</span>`;
        html += `${mostrarMes}</span><span class="cal-dots">${cantidad}${puntos}</span></button>`;
      }

      html += `</div>`;
    }

    demoCalendar.innerHTML = html;
  }

  function renderDay() {
    const fecha = state.seleccionada;
    const hoy = hoyISO();
    const turnosDelDia = state.turnos
      .filter((turno) => turno.fecha === fecha)
      .sort((a, b) => a.hora.localeCompare(b.hora));
    const activos = turnosDelDia.filter((turno) => turno.estado !== "cancelado");
    const cancelados = turnosDelDia.length - activos.length;

    demoDayTitle.textContent = fecha === hoy ? `${fechaLarga(fecha)} · Hoy` : fechaLarga(fecha);

    if (activos.length === 0 && cancelados === 0) {
      demoDaySummary.textContent = "Sin turnos";
    } else {
      const resumenActivos = `${activos.length} turno${activos.length === 1 ? "" : "s"}`;
      demoDaySummary.textContent = cancelados
        ? `${resumenActivos} · ${cancelados} cancelado${cancelados === 1 ? "" : "s"}`
        : resumenActivos;
    }

    if (turnosDelDia.length === 0) {
      demoDayList.innerHTML = `<div class="demo-empty">
        <span class="demo-empty-icon"><svg class="icon" aria-hidden="true"><use href="#i-plus"></use></svg></span>
        <p>No hay turnos para este día.<br />Podés crear el primero.</p>
        <button type="button" data-empty-new>Crear turno</button>
      </div>`;
      return;
    }

    demoDayList.innerHTML = turnosDelDia
      .map((turno) => {
        const cliente = buscarCliente(turno.clienteId) || { nombre: "Cliente" };
        const profesional = buscarProfesional(turno.profesionalId) || {
          nombre: "Sin profesional",
        };
        const servicio = buscarServicio(turno.servicioId) || {
          nombre: "Sin servicio",
        };
        const estado = ESTADOS[turno.estado] || ESTADOS.pendiente;
        const acciones = [];

        acciones.push(
          `<button type="button" data-action="editar" data-id="${turno.id}">Editar</button>`,
        );

        if (turno.estado === "pendiente") {
          acciones.push(
            `<button type="button" data-action="confirmar" data-id="${turno.id}">Confirmar</button>`,
          );
        }

        if (
          (turno.estado === "pendiente" || turno.estado === "confirmado") &&
          fecha === hoy
        ) {
          acciones.push(
            `<button type="button" data-action="atender" data-id="${turno.id}">Atender</button>`,
          );
        }

        if (turno.estado === "pendiente" || turno.estado === "confirmado") {
          acciones.push(
            `<button type="button" data-action="ausente" data-id="${turno.id}">Ausente</button>`,
          );
          acciones.push(
            `<button type="button" data-action="cancelar" data-id="${turno.id}">Cancelar</button>`,
          );
        } else if (turno.estado === "ausente") {
          acciones.push(
            `<button type="button" data-action="cancelar" data-id="${turno.id}">Cancelar</button>`,
          );
        } else if (turno.estado === "cancelado") {
          acciones.push(
            `<button type="button" data-action="reactivar" data-id="${turno.id}">Reactivar</button>`,
          );
        }

        return `<article class="turno-card estado-${turno.estado}" data-turno="${turno.id}">
          <span class="turno-time">${esc(turno.hora)}</span>
          <div class="turno-main">
            <div class="turno-top">
              <strong>${esc(cliente.nombre)}</strong>
              <span class="turno-status ${estado.clase}">${estado.etiqueta}</span>
            </div>
            <p class="turno-meta">${esc(servicio.nombre)} · ${esc(profesional.nombre)}</p>
            ${
              turno.notas
                ? `<p class="turno-nota">${esc(turno.notas)}</p>`
                : ""
            }
            ${
              turno.estado === "cancelado" && turno.motivo
                ? `<p class="turno-motivo">Motivo: ${esc(turno.motivo)}</p>`
                : ""
            }
            <div class="turno-actions">${acciones.join("")}</div>
          </div>
        </article>`;
      })
      .join("");
  }

  function render() {
    renderCalendar();
    renderDay();
  }

  function mostrarToast(mensaje) {
    if (!demoToast) return;
    window.clearTimeout(toastTimer);
    demoToast.textContent = mensaje;
    demoToast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => {
      demoToast.classList.remove("is-visible");
    }, 3600);
  }

  function asegurarVentana(fecha) {
    const fin = sumarDias(state.inicioSemana, 34);
    if (fecha < state.inicioSemana || fecha > fin) {
      state.inicioSemana = lunesDe(fecha);
    }
  }

  function poblarSelects() {
    const clientePrevio = turnoCliente.value;
    const profesionalPrevio = turnoProfesional.value;
    const servicioPrevio = turnoServicio.value;

    const clientes = [...state.clientes].sort((a, b) =>
      a.nombre.localeCompare(b.nombre, "es"),
    );

    turnoCliente.innerHTML =
      `<option value="">Elegí un cliente</option>` +
      clientes
        .map(
          (cliente) =>
            `<option value="${cliente.id}">${esc(cliente.nombre)}</option>`,
        )
        .join("") +
      `<option value="__nuevo">+ Nuevo cliente</option>`;

    turnoProfesional.innerHTML =
      `<option value="">Elegí un profesional</option>` +
      state.profesionales
        .map(
          (profesional) =>
            `<option value="${profesional.id}">${esc(profesional.nombre)} · ${esc(
              profesional.rol,
            )}</option>`,
        )
        .join("");

    turnoServicio.innerHTML =
      `<option value="">Sin servicio (30 min)</option>` +
      state.servicios
        .map(
          (servicio) =>
            `<option value="${servicio.id}">${esc(servicio.nombre)} (${servicio.duracion} min)</option>`,
        )
        .join("");

    if (clientePrevio && [...turnoCliente.options].some((opcion) => opcion.value === clientePrevio)) {
      turnoCliente.value = clientePrevio;
    }
    if (
      profesionalPrevio &&
      [...turnoProfesional.options].some((opcion) => opcion.value === profesionalPrevio)
    ) {
      turnoProfesional.value = profesionalPrevio;
    }
    if (
      servicioPrevio &&
      [...turnoServicio.options].some((opcion) => opcion.value === servicioPrevio)
    ) {
      turnoServicio.value = servicioPrevio;
    }
  }

  function actualizarNuevoCliente() {
    const esNuevo = turnoCliente.value === "__nuevo";
    nuevoCliente.hidden = !esNuevo;
    if (!esNuevo) {
      turnoNuevoNombre.value = "";
      turnoNuevoTelefono.value = "";
    }
  }

  function verificarHorario(fecha, hora, profesionalId, servicioId, excluirId) {
    const profesional = buscarProfesional(profesionalId);
    if (!profesional) return { ok: false, mensaje: "Elegí un profesional." };

    const duracion = duracionServicio(servicioId);
    const inicio = minutos(hora);
    const fin = inicio + duracion;

    if (inicio < minutos(profesional.inicio) || fin > minutos(profesional.fin)) {
      return {
        ok: false,
        mensaje: `Fuera del horario de ${profesional.nombre} (${profesional.inicio}–${profesional.fin}).`,
      };
    }

    for (const turno of state.turnos) {
      if (
        turno.id === excluirId ||
        turno.fecha !== fecha ||
        turno.profesionalId !== Number(profesionalId) ||
        turno.estado === "cancelado"
      ) {
        continue;
      }

      const duracionOtro = duracionServicio(turno.servicioId);
      if (seSolapan(hora, duracion, turno.hora, duracionOtro)) {
        const cliente = buscarCliente(turno.clienteId);
        return {
          ok: false,
          mensaje: `Se superpone con ${cliente ? cliente.nombre : "otro turno"} a las ${
            turno.hora
          }.`,
        };
      }
    }

    const servicio = buscarServicio(servicioId);
    return {
      ok: true,
      mensaje: `Horario disponible · ${servicio ? servicio.nombre : "Sin servicio"} (${duracion} min).`,
    };
  }

  function actualizarAviso() {
    const fecha = turnoFecha.value;
    const hora = turnoHora.value;
    const profesionalId = turnoProfesional.value;

    if (!fecha || !hora || !profesionalId) {
      turnoAviso.textContent = "";
      turnoAviso.className = "form-aviso";
      return;
    }

    const resultado = verificarHorario(
      fecha,
      hora,
      Number(profesionalId),
      turnoServicio.value ? Number(turnoServicio.value) : null,
      state.editandoId,
    );

    turnoAviso.textContent = resultado.mensaje;
    turnoAviso.className = `form-aviso ${resultado.ok ? "ok" : "error"}`;
  }

  function limpiarErrorTurno() {
    turnoError.hidden = true;
    turnoError.textContent = "";
    turnoForm
      .querySelectorAll('[aria-invalid="true"]')
      .forEach((campo) => campo.removeAttribute("aria-invalid"));
  }

  function mostrarErrorTurno(mensaje, campo) {
    turnoError.textContent = mensaje;
    turnoError.hidden = false;
    if (campo) {
      campo.setAttribute("aria-invalid", "true");
      campo.focus();
    }
  }

  function validarFormulario() {
    if (!turnoFecha.value) {
      return { ok: false, mensaje: "Elegí la fecha del turno.", campo: turnoFecha };
    }

    if (!turnoHora.value) {
      return { ok: false, mensaje: "Elegí la hora del turno.", campo: turnoHora };
    }

    if (!turnoCliente.value) {
      return { ok: false, mensaje: "Elegí un cliente.", campo: turnoCliente };
    }

    if (turnoCliente.value === "__nuevo" && !turnoNuevoNombre.value.trim()) {
      return {
        ok: false,
        mensaje: "Poné el nombre del cliente nuevo.",
        campo: turnoNuevoNombre,
      };
    }

    if (!turnoProfesional.value) {
      return {
        ok: false,
        mensaje: "Elegí el profesional.",
        campo: turnoProfesional,
      };
    }

    const resultado = verificarHorario(
      turnoFecha.value,
      turnoHora.value,
      Number(turnoProfesional.value),
      turnoServicio.value ? Number(turnoServicio.value) : null,
      state.editandoId,
    );

    if (!resultado.ok) {
      return { ok: false, mensaje: resultado.mensaje, campo: turnoHora };
    }

    return { ok: true };
  }

  function abrirTurno(id = null, fecha = state.seleccionada) {
    state.editandoId = id;
    poblarSelects();

    const turno = id ? state.turnos.find((item) => item.id === id) : null;

    turnoTitle.textContent = turno ? "Editar turno" : "Nuevo turno";
    turnoSubmit.textContent = turno ? "Guardar cambios" : "Guardar turno";
    turnoFecha.value = turno ? turno.fecha : fecha;
    turnoHora.value = turno ? turno.hora : "";
    turnoCliente.value = turno ? String(turno.clienteId) : "";
    turnoProfesional.value = turno ? String(turno.profesionalId) : "";
    turnoServicio.value = turno && turno.servicioId ? String(turno.servicioId) : "";
    turnoNotas.value = turno ? turno.notas || "" : "";
    turnoNuevoNombre.value = "";
    turnoNuevoTelefono.value = "";

    actualizarNuevoCliente();
    limpiarErrorTurno();
    actualizarAviso();

    if (!turnoDialog.open) turnoDialog.showModal();

    window.setTimeout(() => {
      if (turno) turnoHora.focus();
      else turnoCliente.focus();
    }, 40);
  }

  function abrirCancelacion(id) {
    const turno = state.turnos.find((item) => item.id === id);
    if (!turno) return;

    const cliente = buscarCliente(turno.clienteId);
    state.cancelandoId = id;
    cancelCopy.textContent = `${cliente ? cliente.nombre : "Cliente"} · ${fechaLarga(
      turno.fecha,
    )} a las ${turno.hora}.`;
    cancelMotivo.value = "";
    cancelMotivo.removeAttribute("aria-invalid");
    cancelError.hidden = true;
    cancelError.textContent = "";

    if (!cancelDialog.open) cancelDialog.showModal();
    window.setTimeout(() => cancelMotivo.focus(), 40);
  }

  function cambiarEstado(id, estado) {
    const turno = state.turnos.find((item) => item.id === id);
    if (!turno) return;

    if (estado === "atendido" && turno.fecha !== hoyISO()) {
      mostrarToast("Solo podés marcar como atendido el mismo día del turno.");
      return;
    }

    turno.estado = estado;
    if (estado !== "cancelado") turno.motivo = null;

    render();

    const cliente = buscarCliente(turno.clienteId);
    const etiqueta = ESTADOS[estado] ? ESTADOS[estado].etiqueta.toLowerCase() : estado;
    mostrarToast(
      `Turno de ${cliente ? cliente.nombre : "cliente"} marcado como ${etiqueta}.`,
    );
  }

  function cerrarDialogo(dialogo) {
    if (dialogo && dialogo.open) dialogo.close();
  }

  demoPrev.addEventListener("click", () => {
    state.inicioSemana = sumarDias(state.inicioSemana, -7);
    state.seleccionada = state.inicioSemana;
    render();
  });

  demoNext.addEventListener("click", () => {
    state.inicioSemana = sumarDias(state.inicioSemana, 7);
    state.seleccionada = state.inicioSemana;
    render();
  });

  demoToday.addEventListener("click", () => {
    const hoy = hoyISO();
    state.inicioSemana = lunesDe(hoy);
    state.seleccionada = hoy;
    render();
  });

  demoNew.addEventListener("click", () => abrirTurno());
  demoNewDay.addEventListener("click", () => abrirTurno(null, state.seleccionada));

  demoReset.addEventListener("click", () => {
    cerrarDialogo(turnoDialog);
    cerrarDialogo(cancelDialog);
    state = crearEstadoInicial();
    render();
    mostrarToast("Demo reiniciada. Todo volvió al estado inicial.");
  });

  demoCalendar.addEventListener("click", (event) => {
    const dia = event.target.closest("[data-date]");
    if (dia) {
      state.seleccionada = dia.dataset.date;
      render();
      return;
    }

    const semana = event.target.closest("[data-week]");
    if (semana) {
      state.seleccionada = semana.dataset.week;
      render();
    }
  });

  demoDayList.addEventListener("click", (event) => {
    const boton = event.target.closest("button");
    if (!boton) return;

    if (boton.matches("[data-empty-new]")) {
      abrirTurno(null, state.seleccionada);
      return;
    }

    const accion = boton.dataset.action;
    const id = Number(boton.dataset.id);
    if (!accion || !id) return;

    if (accion === "editar") {
      abrirTurno(id);
      return;
    }

    if (accion === "cancelar") {
      abrirCancelacion(id);
      return;
    }

    if (accion === "confirmar") {
      cambiarEstado(id, "confirmado");
      return;
    }

    if (accion === "atender") {
      cambiarEstado(id, "atendido");
      return;
    }

    if (accion === "ausente") {
      cambiarEstado(id, "ausente");
      return;
    }

    if (accion === "reactivar") {
      cambiarEstado(id, "pendiente");
    }
  });

  turnoForm.addEventListener("submit", (event) => {
    event.preventDefault();
    limpiarErrorTurno();

    const validacion = validarFormulario();
    if (!validacion.ok) {
      mostrarErrorTurno(validacion.mensaje, validacion.campo);
      return;
    }

    let clienteId = Number(turnoCliente.value);

    if (turnoCliente.value === "__nuevo") {
      const nuevoClienteCreado = {
        id: siguienteId(state.clientes),
        nombre: turnoNuevoNombre.value.trim(),
        telefono: turnoNuevoTelefono.value.trim(),
      };
      state.clientes.push(nuevoClienteCreado);
      clienteId = nuevoClienteCreado.id;
    }

    const datos = {
      fecha: turnoFecha.value,
      hora: turnoHora.value,
      clienteId,
      profesionalId: Number(turnoProfesional.value),
      servicioId: turnoServicio.value ? Number(turnoServicio.value) : null,
      notas: turnoNotas.value.trim(),
    };

    if (state.editandoId) {
      const turno = state.turnos.find((item) => item.id === state.editandoId);
      if (turno) Object.assign(turno, datos);
      mostrarToast("Turno actualizado.");
    } else {
      state.turnos.push({
        id: siguienteId(state.turnos),
        ...datos,
        estado: "pendiente",
        motivo: null,
      });
      mostrarToast("Turno creado. Quedó como pendiente.");
    }

    state.seleccionada = datos.fecha;
    asegurarVentana(datos.fecha);
    cerrarDialogo(turnoDialog);
    render();
  });

  turnoForm.addEventListener("input", (event) => {
    if (event.target.matches("input, select, textarea")) {
      event.target.removeAttribute("aria-invalid");
    }
    actualizarAviso();
  });

  turnoForm.addEventListener("change", (event) => {
    if (event.target === turnoCliente) actualizarNuevoCliente();
    actualizarAviso();
  });

  cancelForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const motivo = cancelMotivo.value.trim();

    if (!motivo) {
      cancelError.textContent = "Indicá el motivo de la cancelación.";
      cancelError.hidden = false;
      cancelMotivo.setAttribute("aria-invalid", "true");
      cancelMotivo.focus();
      return;
    }

    const turno = state.turnos.find((item) => item.id === state.cancelandoId);
    if (!turno) return;

    turno.estado = "cancelado";
    turno.motivo = motivo;
    cancelDialog.close();
    render();
    mostrarToast("Turno cancelado.");
  });

  cancelMotivo.addEventListener("input", () => {
    cancelMotivo.removeAttribute("aria-invalid");
    cancelError.hidden = true;
    cancelError.textContent = "";
  });

  document.querySelectorAll("[data-close]").forEach((boton) => {
    boton.addEventListener("click", () => {
      cerrarDialogo(boton.closest("dialog"));
    });
  });

  document.querySelectorAll("dialog").forEach((dialogo) => {
    dialogo.addEventListener("click", (event) => {
      if (event.target === dialogo) dialogo.close();
    });
  });

  turnoDialog.addEventListener("close", () => {
    state.editandoId = null;
  });

  cancelDialog.addEventListener("close", () => {
    state.cancelandoId = null;
  });

  render();
})();
