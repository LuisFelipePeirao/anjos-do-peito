<?php

namespace Database\Seeders;

use App\Models\Beneficiaria;
use App\Models\BombaLeite;
use App\Models\CategoriaAtendimento;
use App\Models\CategoriaMaterial;
use App\Models\Doador;
use App\Models\LocalAtendimento;
use App\Models\Material;
use App\Models\ModeloBomba;
use App\Models\Procedimento;
use App\Models\User;
use App\Services\AttendanceService;
use App\Services\PumpLoanService;
use App\Services\PumpService;
use App\Services\RentalBillingService;
use App\Services\StockMovementService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class PresentationDemoSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function () {
            // A carga é única: repetir o comando não recria cenários já utilizados na apresentação.
            if (BombaLeite::where('codigo', 'DEMO-TCC-01')->exists()) {
                return;
            }

            $beneficiaries = Beneficiaria::with('criancas')->where('situacao', 'ativo')->orderBy('id')->take(4)->get();
            $professional = User::whereIn('perfil', ['administrador', 'enfermeira'])->orderBy('id')->first();
            if ($beneficiaries->isEmpty() || ! $professional) {
                throw new RuntimeException('Cadastre uma beneficiária ativa e um profissional antes da carga de demonstração.');
            }

            $today = now('America/Sao_Paulo')->startOfDay();
            $location = LocalAtendimento::where('ativo', true)->first()
                ?? LocalAtendimento::create(['nome' => '[DEMO] Sala de acolhimento', 'ativo' => true]);
            $category = CategoriaAtendimento::where('ativo', true)->first()
                ?? CategoriaAtendimento::create(['nome' => '[DEMO] Acompanhamento', 'ativo' => true]);
            $procedure = Procedimento::where('ativo', true)->first()
                ?? Procedimento::create(['nome' => '[DEMO] Orientação simulada', 'ativo' => true]);

            $subjects = ['Acolhimento inicial', 'Retorno de acompanhamento', 'Conferência do uso da bomba', 'Orientações de rotina', 'Acompanhamento da evolução', 'Revisão do plano de retorno'];
            foreach (range(0, 23) as $index) {
                $beneficiary = $beneficiaries[$index < 8 ? 0 : ($index - 8) % $beneficiaries->count()];
                $status = $index < 12 ? 'realizado' : ($index < 18 ? 'em_atendimento' : ($index < 22 ? 'agendado' : 'cancelado'));
                $date = match ($status) {
                    'realizado' => $today->copy()->subDays(84 - $index * 6),
                    'em_atendimento' => $today->copy()->subDays($index % 3),
                    'agendado' => $today->copy()->addDays($index - 17),
                    default => $today->copy()->subDays(8 + $index % 2),
                };
                app(AttendanceService::class)->store([
                    'save_as' => $status === 'em_atendimento' ? 'draft' : 'final',
                    'status' => $status, 'date' => $date->toDateString(), 'time' => sprintf('%02d:00', 9 + $index % 7),
                    'duration' => '00:45', 'modality' => 'presencial', 'location' => $location->id,
                    'beneficiary' => $beneficiary->id, 'child' => $beneficiary->criancas->first()?->id,
                    'professional' => $professional->id, 'attendance_category' => $category->id, 'procedure' => $procedure->id,
                    'summary' => '[DEMO TCC] '.$subjects[$index % count($subjects)],
                    'objective' => 'Registro fictício para demonstrar o acompanhamento longitudinal.',
                    'complaint' => 'Dúvidas simuladas sobre a rotina de amamentação.',
                    'evaluation' => $status === 'em_atendimento' ? 'Avaliação simulada iniciada; completar durante a demonstração.' : 'Avaliação fictícia registrada para demonstração.',
                    'conduct' => $status === 'em_atendimento' ? null : 'Conduta simulada registrada; retorno de demonstração.',
                    'notes' => '[DEMO TCC] Dados inteiramente fictícios, sem valor clínico.',
                ]);
            }

            $model = ModeloBomba::first() ?? ModeloBomba::create(['fabricante' => 'Demonstração', 'modelo' => 'TCC']);
            $pumps = collect(range(1, 10))->map(fn ($index) => BombaLeite::create([
                'codigo' => sprintf('DEMO-TCC-%02d', $index), 'id_modelo' => $model->id,
                'num_serie' => sprintf('FICTICIO-TCC-%02d', $index), 'situacao' => 'disponivel', 'origem' => 'doacao',
                'data_aquisicao' => $today->copy()->subDays(120), 'acessorios' => '[DEMO] Frasco, funil e fonte.',
            ]));
            foreach (range(0, 7) as $index) {
                $historical = $index < 3;
                $rental = in_array($index, [0, 1, 3, 4, 5], true);
                $withdrawal = $today->copy()->subDays($historical ? 90 : 40);
                $loan = app(PumpLoanService::class)->create([
                    'pump' => $pumps[$index]->id, 'beneficiary' => $beneficiaries[$index % $beneficiaries->count()]->id,
                    'contract_type' => $rental ? 'aluguel' : 'emprestimo',
                    'withdrawn_at' => $withdrawal->toDateString(),
                    'expected_return' => $historical ? $withdrawal->copy()->addDays(30)->toDateString() : $today->copy()->addDays($index === 7 ? -3 : 30)->toDateString(),
                    'monthly_fee' => 45 + $index * 5, 'due_day' => $withdrawal->day,
                    'billing_method' => 'pix', 'first_billing_at' => $withdrawal->toDateString(),
                    'term_signed' => in_array($index, [3, 6], true),
                    'notes' => '[DEMO TCC] Contrato fictício para apresentação.',
                ], $professional->id);
                if ($historical) {
                    $loan->pagamentos()->update(['situacao' => 'pago', 'data_pagamento' => $withdrawal]);
                    app(PumpService::class)->returnLoan($pumps[$index]->refresh(), ['returned_at' => $withdrawal->copy()->addDays(25)->toDateString(), 'return_notes' => '[DEMO] Devolução conferida.'], $professional->id);
                } else {
                    app(RentalBillingService::class)->generate($loan, $today);
                    $loan->pagamentos()->where('situacao', 'pendente')->whereDate('data_vencimento', '<', $today->toDateString())->update(['situacao' => 'atrasado']);
                    if ($index === 3) {
                        $loan->pagamentos()->oldest('data_vencimento')->first()?->update(['situacao' => 'pago', 'data_pagamento' => $withdrawal]);
                    }
                }
            }

            foreach ([0, 1, 2, 8, 9] as $index) {
                $historical = $index < 3;
                $start = $today->copy()->subDays($historical ? 60 : 2);
                $maintenance = app(PumpService::class)->openMaintenance($pumps[$index], [
                    'started_at' => $start->toDateString(), 'type' => $index % 2 ? 'preventiva' : 'higienizacao',
                    'description' => '[DEMO TCC] '.($index === 9 ? 'Revisão da fonte e conferência dos acessórios.' : 'Higienização e conferência do equipamento.'),
                    'status' => $index === 9 ? 'em_andamento' : 'aberta', 'notes' => 'Registro fictício para demonstração.',
                ], $professional->id);
                if ($index < 2) {
                    app(PumpService::class)->finishMaintenance($pumps[$index], $maintenance, ['finished_at' => $start->copy()->addDay()->toDateString(), 'notes' => '[DEMO] Equipamento liberado.']);
                } elseif ($index === 2) {
                    app(PumpService::class)->cancelMaintenance($pumps[$index], $maintenance, ['notes' => '[DEMO] Cancelada após nova conferência.']);
                }
            }

            $stockCategory = CategoriaMaterial::create(['nome' => '[DEMO TCC] Materiais de apoio', 'ativo' => true]);
            $materials = collect(['Fralda de demonstração', 'Kit de higiene', 'Frasco coletor'])->map(fn ($name) => Material::create([
                'nome' => '[DEMO] '.$name, 'id_categoria' => $stockCategory->id, 'unidade_medida' => 'unidade', 'estoque_minimo' => 10,
            ]));
            $donor = Doador::create(['nome' => '[DEMO] Campanha solidária TCC', 'email' => 'campanha-tcc@example.test']);
            foreach ([60, 20] as $days) {
                app(StockMovementService::class)->create([
                    'tipo' => 'entrada', 'id_doador' => $donor->id, 'data_hora' => $today->copy()->subDays($days)->setHour(8)->toDateTimeString(),
                    'situacao' => 'recebida', 'observacao' => '[DEMO TCC] Entrada fictícia de materiais.',
                    'items' => $materials->map(fn ($material) => ['id_material' => $material->id, 'quantidade' => 30])->all(),
                ], $professional->id);
            }
            foreach (range(0, 11) as $index) {
                app(StockMovementService::class)->create([
                    'tipo' => 'saida', 'id_beneficiaria' => $beneficiaries[$index % $beneficiaries->count()]->id,
                    'data_hora' => $today->copy()->subDays(18 - $index)->setHour(10)->toDateTimeString(),
                    'situacao' => $index < 8 ? 'entregue' : ($index < 10 ? 'pendente' : 'cancelada'),
                    'observacao' => '[DEMO TCC] Distribuição fictícia para demonstrar o histórico.',
                    'items' => [
                        ['id_material' => $materials[$index % 3]->id, 'quantidade' => 2],
                        ['id_material' => $materials[($index + 1) % 3]->id, 'quantidade' => 1],
                    ],
                ], $professional->id);
            }
        });
    }
}
