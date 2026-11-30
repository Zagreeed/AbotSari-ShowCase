<?php

namespace App\Http\Requests\Rating;

use Illuminate\Foundation\Http\FormRequest;

class StoreRatingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->shopperProfile !== null;
    }

    protected function prepareForValidation(): void
    {
        $comment = $this->input('comment');
        if (is_string($comment)) {
            $comment = trim($comment);
            $this->merge(['comment' => $comment === '' ? null : $comment]);
        }
    }

    public function rules(): array
    {
        return [
            'score' => ['required', 'integer', 'between:'.config('commercial.ratings.score_minimum').','.config('commercial.ratings.score_maximum')],
            'comment' => ['nullable', 'string', 'max:'.config('commercial.ratings.comment_maximum')],
        ];
    }
}
