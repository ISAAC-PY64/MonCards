// O escultor em segundo plano, para a tela não travar enquanto ele trabalha.
import { conferir, esculpir } from './escultor.mjs';

onmessage = ({ data: { id, receita, malha } }) => {
  try {
    const q = conferir(receita);
    if (q.erros.length) return postMessage({ id, erros: q.erros });
    const { escultura, textura } = esculpir(q.receita, { malha, aviso: texto => postMessage({ id, aviso: texto }) });
    return postMessage({ id, escultura, textura, receita: q.receita }, [textura.pontos.buffer]);
  } catch (erro) { console.error(erro); return postMessage({ id, erros: [`Não deu para esculpir: ${erro.message}`] }); }
};
