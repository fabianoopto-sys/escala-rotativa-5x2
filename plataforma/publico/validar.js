'use strict';
// Validação pública: mostra apenas os dados mínimos do certificado.
document.addEventListener('DOMContentLoaded', async () => {
  const { trocar, api, h, br } = PM, raiz = document.getElementById('raiz');
  const token = decodeURIComponent(location.pathname.split('/').filter(Boolean)[1] || '');
  let r;
  try { r = await api('GET', `/api/validar/${encodeURIComponent(token)}`); } catch { r = { valido: false }; }
  if (!r.numero) return trocar(raiz, h('h1', {}, 'Certificado não encontrado'), h('p', {}, 'O código informado não corresponde a nenhum certificado emitido.'));
  trocar(raiz, 
    h('h1', {}, r.valido ? 'Certificado válido' : 'Certificado CANCELADO'),
    h('div', { class: `aviso ${r.valido ? 'ok' : 'erro'}` }, r.valido ? 'Este certificado consta no registro oficial da empresa.' : 'Este certificado foi cancelado e não tem validade.'),
    h('dl', {}, ...[['Número', r.numero], ['Nome', r.nome], ['Certificação', r.certificacao], ['Categoria', r.categoria], ['Carga horária', `${r.cargaHoraria} h`], ['Concluído em', br(r.concluidoEm)], ['Emitido em', br(r.emitidoEm)]]
      .flatMap(([k, v]) => [h('dt', { class: 'muted' }, k), h('dd', { style: 'margin:0 0 .5em' }, v)])),
    h('p', { class: 'muted' }, 'Certificação interna, de natureza não acadêmica, emitida pela Óticas Mundial.'));
});
