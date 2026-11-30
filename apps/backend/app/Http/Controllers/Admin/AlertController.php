<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AdminIndexRequest;
use App\Http\Resources\AdminAlertResource;
use App\Services\Admin\AdminAlerts;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Pagination\LengthAwarePaginator;

class AlertController extends Controller
{
    public function __invoke(AdminIndexRequest $request, AdminAlerts $alerts): AnonymousResourceCollection
    {
        $alerts = $alerts->all();
        $perPage = $request->integer('per_page', 15);
        $page = max(1, $request->integer('page', 1));
        $paginator = new LengthAwarePaginator($alerts->forPage($page, $perPage), $alerts->count(), $perPage, $page, ['path' => $request->url(), 'query' => $request->query()]);

        return AdminAlertResource::collection($paginator);
    }
}
