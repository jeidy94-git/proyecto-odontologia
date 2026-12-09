/* pacientes.html (admin, asistente y doctor) — GET/POST/PUT/DELETE /api/pacientes
   El odontólogo solo consulta (su página no trae formulario ni botones de editar/eliminar). */
(() => {
  'use strict';
  const { api, ui } = window.DC;
  const { $, $$, fmt } = ui;
  const tabla = $('table');
  const form = $('form[data-form="paciente"]');
  const dlgEliminar = $('#dlg-eliminar');
  const ETIQUETA_DOC = { CC: 'CC', TI: 'TI', CE: 'CE', PA: 'PA' };

  /** Pone el nombre y el enlace a la historia en la celda "Paciente" (avatar + link). */
  function celdaPaciente(tr, p) {
    const nombre = `${p.nombres} ${p.apellidos}`;
    const td = ui.celda(tr, 'Paciente');
    const avatar = $('.avatar', td);
    if (avatar) {
      avatar.className = avatar.className.replace(/avatar--tone-\d+/, `avatar--tone-${p.id_paciente % 6}`);
      avatar.title = nombre;
      avatar.setAttribute('aria-label', nombre);
      $('span', avatar).textContent = fmt.iniciales(nombre);
    }
    // Sin enlace (recepción no ve historias): el nombre va en el <span> que sigue al avatar.
    const texto = $('.cell-person > span:not(.avatar)', td);
    if (texto && !$('a', texto)) texto.textContent = nombre;
    $$('a[href*="historia.html"]', tr).forEach((a) => {
      a.href = a.getAttribute('href').replace(/#paciente-\d+/, `#paciente-${p.id_paciente}`);
      if (a.classList.contains('link')) {
        a.textContent = nombre;
        a.title = `Abrir la historia clínica de ${nombre}`;
      } else a.title = a.ariaLabel = `Ver historia clínica: ${nombre}`;
    });
    $$('[data-dialog-open]', tr).forEach((b) => {
      b.title = b.ariaLabel = `${b.dataset.dialogOpen === 'dlg-eliminar' ? 'Eliminar' : 'Editar'}: ${nombre}`;
    });
  }

  async function cargar() {
    ui.estadoTabla(tabla, 'Cargando pacientes…');
    let pacientes;
    try {
      pacientes = await api.get('/pacientes');
    } catch (err) {
      ui.estadoTabla(tabla, err.message);
      throw err;
    }
    ui.estadoTabla(tabla);
    pacientes.sort((a, b) => `${a.apellidos} ${a.nombres}`.localeCompare(`${b.apellidos} ${b.nombres}`, 'es'));
    ui.filas(
      tabla,
      pacientes,
      (tr, p) => {
        celdaPaciente(tr, p);
        ui.poner(tr, 'Documento', `${ETIQUETA_DOC[p.tipo_documento] ?? p.tipo_documento} ${p.numero_documento}`);
        ui.poner(tr, 'Celular', p.telefono);
        ui.poner(tr, 'Correo', p.email || '—');
        ui.poner(tr, 'EPS', p.eps_aseguradora || '—');
        ui.poner(tr, 'Registro', fmt.fecha(p.fecha_registro));
      },
      { key: (p) => p.id_paciente, buscar: (p) => fmt.buscar(p.nombres, p.apellidos, p.numero_documento, p.email, p.telefono) },
    );
  }

  /* ---- Departamento → municipios (DIVIPOLA): solo los del departamento elegido ---- */
  const selDep = form && $('[name="departamento"]', form);
  const selMun = form && $('[name="municipio"]', form);
  function filtrarMunicipios() {
    if (!selDep || !selMun) return;
    const dep = selDep.value;
    $$('optgroup', selMun).forEach((g) => {
      const visible = !dep || g.dataset.departamento === dep;
      g.hidden = !visible;
      g.disabled = !visible;
    });
    const elegido = selMun.selectedOptions[0];
    if (elegido?.parentElement?.disabled) selMun.value = '';
  }
  selDep?.addEventListener('change', filtrarMunicipios);

  /* ---- Crear / editar ---- */
  if (form) {
    $('#dlg-paciente')?.addEventListener('dc:abrir', (event) => {
      // ui.js ya llenó el formulario en modo editar; el municipio se elige después de filtrar.
      const p = event.target._registro;
      filtrarMunicipios();
      if (event.detail.opener.dataset.dialogMode === 'editar' && p) selMun.value = p.municipio ?? '';
    });
    form.addEventListener('reset', () => setTimeout(filtrarMunicipios));

    ui.formulario(form, async (datos, { modo, registro }) => {
      if (modo === 'editar') {
        const p = await api.put(`/pacientes/${registro.id_paciente}`, datos);
        await cargar();
        return `Se actualizaron los datos de ${p.nombres} ${p.apellidos}.`;
      }
      const p = await api.post('/pacientes', datos);
      await cargar();
      return `${p.nombres} ${p.apellidos} quedó registrado con el n.º ${p.id_paciente}.`;
    });
  }

  /* ---- Eliminar ---- */
  if (dlgEliminar) {
    dlgEliminar.addEventListener('dc:abrir', () => {
      const p = dlgEliminar._registro;
      const msg = $('.dialog__message', dlgEliminar);
      if (p && msg)
        msg.replaceChildren(
          ui.mensajeDestacado(
            'Se eliminará a ',
            `${p.nombres} ${p.apellidos}`,
            ` (${p.tipo_documento} ${p.numero_documento}) y su historia clínica vacía. Si tiene citas o pagos registrados, no se podrá eliminar.`,
          ),
        );
    });
    ui.accion($('[data-toast]', dlgEliminar), async ({ registro }) => {
      await api.del(`/pacientes/${registro.id_paciente}`);
      await cargar();
      return `${registro.nombres} ${registro.apellidos} fue eliminado.`;
    });
  }

  ui.iniciar(cargar);
})();
