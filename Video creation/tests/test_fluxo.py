import json
from pathlib import Path
import unittest
from unittest.mock import patch

from orquestrador import fluxo


PASTA = Path(__file__).resolve().parents[1]


class TestFluxo(unittest.TestCase):
    @patch.object(fluxo, "invocar")
    def test_revisao_e_aprovacao_da_versao_corrigida(self, invocar):
        plano = json.loads((PASTA / "plano-midia-foundry-roteiro-v1.json").read_text(encoding="utf-8"))
        base = json.loads((PASTA / "plano-midia-roteiro-v1.json").read_text(encoding="utf-8"))
        roteiro = {"status": "roteiro_proposto", "cenas": [
            {"id": c["id_cena"], "duracao_segundos": c["duracao_segundos"],
             "narracao": c["audio"]["narracao"], "texto_na_tela": c["texto_na_tela"]}
            for c in base["plano_midia"]
        ]}
        plano_corrigido = dict(plano, pendencias=["Confirmar a voz do apresentador."])
        invocar.side_effect = [roteiro, plano, {"status": "ajustes_necessarios"},
                               plano_corrigido, {"status": "pronto_para_revisao_humana"}]
        estado = {}
        fluxo.conduzir(estado, "Briefing do piloto")
        resposta = fluxo.conduzir(estado, "APROVAR ROTEIRO roteiro-v1")
        etapa, historico = invocar.call_args.args
        self.assertEqual(etapa, "revisao")
        self.assertIn(fluxo.formato_json(plano), historico[0]["content"])
        self.assertNotIn("APROVAR PLANO", resposta)
        fluxo.conduzir(estado, "APROVAR PLANO plano-v1")
        self.assertEqual(estado["fase"], "revisao")

        fluxo.conduzir(estado, "AJUSTAR PLANO Registrar a pendência de voz")
        fluxo.conduzir(estado, "APROVAR PLANO plano-v1")
        self.assertEqual(estado["fase"], "revisao")
        fluxo.conduzir(estado, "APROVAR PLANO plano-v2")
        self.assertEqual(estado["fase"], "aprovado")
        self.assertEqual(estado["plano"], plano_corrigido)

    def test_dados_pendentes_bloqueiam_aceite(self):
        estado = {"fase": "revisao", "versao_plano": "plano-v1",
                  "parecer": {"status": "pronto_para_revisao_humana", "dados_necessarios": ["voz"]}}
        fluxo.conduzir(estado, "APROVAR PLANO plano-v1")
        self.assertEqual(estado["fase"], "revisao")
