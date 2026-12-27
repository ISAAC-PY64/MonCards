"""Faz a versão em pé (celular e iPad em pé) de um cenário de batalha do MonCards2.

Uso:  python scripts/fundo-celular.py <arte original> <saida.webp> --chao 545 [--ceu 185] [--frente 0.65]
Precisa de: pip install pillow numpy scipy

--chao    linha da arte (em pixels, de cima para baixo) em que começa o chão livre, sem muro nem grama alta
--ceu     quantos pixels cortar de cima, para o que importa (torcida, montanhas) ficar maior
--frente  tamanho das pedras da frente em relação à arte: a arte já cresce para a frente, e em pé cresceria demais
          perto dos monstros. Ajuste até uma pedra da frente ter mais ou menos a largura de um monstro.

Na arena em pé, os monstros de trás pisam a 29% da altura (LAYOUTS.tall em MonCards2/js/arena.js); por isso a cena
ocupa os 28,5% de cima e o chão é prolongado em perspectiva até embaixo. O arquivo de saída vai no CSS com "cover".
Confira sempre em 320, 375, 390 e 430 px de largura e no iPad em pé.
"""
import argparse
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

args = argparse.ArgumentParser()
args.add_argument('arte'); args.add_argument('saida')
args.add_argument('--chao', type=int, required=True); args.add_argument('--ceu', type=int, default=0)
args.add_argument('--frente', type=float, default=.65)
o = args.parse_args()

art = np.asarray(Image.open(o.arte).convert('RGB')).astype('float32')
H, W = art.shape[:2]
w, h, scene = 1180, 1400, .285
top = scene * h
scale = top / (o.chao - o.ceu)
y, x = np.mgrid[:h, :w].astype('float32')
t = np.clip((y - top) / (h - top), 0, 1)
grow = 1 + (o.frente - 1) * t
source_x = W / 2 + (x - w / 2) / scale / np.where(y < top, 1, grow)
source_y = np.where(y < top, o.ceu + y / scale, o.chao + (H - 1 - o.chao) * o.frente * t / grow)
out = np.stack([ndimage.map_coordinates(art[..., c], [source_y, source_x], order=1, mode='mirror') for c in range(3)], -1)
Image.fromarray(np.clip(out, 0, 255).astype('uint8')).filter(ImageFilter.UnsharpMask(2, 80, 2)).save(o.saida, quality=82, method=6)
