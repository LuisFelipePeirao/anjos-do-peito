<?php

namespace App\Http\Requests\Pumps;

use Illuminate\Foundation\Http\FormRequest;

class ReturnPumpLoanRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->canManageAttendances() ?? false;
    }

    public function rules(): array
    {
        $loan = $this->route('pump')?->cessoes()
            ->whereIn('situacao', ['ativa', 'atrasada'])
            ->latest('data_retirada')->first();

        return [
            'returned_at' => ['required', 'date', ...($loan ? ['after_or_equal:'.$loan->data_retirada->toDateString()] : [])],
            'return_notes' => ['nullable', 'string'],
        ];
    }

    public function messages(): array
    {
        return [
            'returned_at.required' => 'A data de devolução é obrigatória.',
            'returned_at.date' => 'Informe uma data de devolução válida.',
            'returned_at.after_or_equal' => 'A devolução deve ser na mesma data ou após a retirada.',
        ];
    }
}
