import { useMutation, useQueryClient } from '@tanstack/react-query';
import { formatVietnameseDate } from '../lib/date';
import { api } from '../lib/api';
import { KitRecipeRequest } from '../lib/types';

const statusLabels = { PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Đã từ chối' };

function quantity(value: string | null) {
  return value === null ? '—' : Number(value).toLocaleString('vi-VN');
}

export function KitRecipeRequests({
  kitId,
  requests,
  canReview,
}: {
  kitId: string;
  requests: KitRecipeRequest[];
  canReview: boolean;
}) {
  const queryClient = useQueryClient();
  const review = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'APPROVED' | 'REJECTED' }) =>
      api<KitRecipeRequest>(`/kits/${kitId}/recipe-requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      }),
    onSuccess: async (request) => {
      const keys = [['kit-recipe-requests', kitId]];
      if (request.status === 'APPROVED') keys.push(['kits'], ['kit-summary'], ['dashboard']);
      await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
    onError: () => queryClient.invalidateQueries({ queryKey: ['kit-recipe-requests', kitId] }),
  });

  return <section className="card compact" aria-label="Yêu cầu chỉnh sửa định mức">
    <h2>Yêu cầu chỉnh sửa</h2>
    {!requests.length && <p>Chưa có yêu cầu cho KIT này.</p>}
    {review.isSuccess && <div className="alert alert-success" role="status">
      {review.data.status === 'APPROVED' ? 'Đã duyệt và cập nhật định mức.' : 'Đã từ chối yêu cầu.'}
    </div>}
    {review.error && <div className="alert alert-error" role="alert">{review.error.message}</div>}
    {requests.map((request) => <details key={request.id} className="kit-request" open={request.status === 'PENDING' || undefined}>
      <summary>
        <span className={`status status-${request.status.toLowerCase()}`}>{statusLabels[request.status]}</span>
        <span>{request.requestedBy.fullName} · {formatVietnameseDate(request.createdAt)}</span>
      </summary>
      {request.reviewedBy && request.reviewedAt && <p>
        Xử lý bởi {request.reviewedBy.fullName} ngày {formatVietnameseDate(request.reviewedAt)}.
      </p>}
      <div className="table-wrap kit-recipe-table">
        <table>
          <thead><tr><th>Vật tư</th><th>ĐVT</th><th className="number">Số lượng cũ</th><th className="number">Số lượng đề xuất</th></tr></thead>
          <tbody>{request.changes.map(({ material, before, after }) => <tr key={material.id}>
            <td>{material.code} — {material.name}</td>
            <td>{material.unit}</td>
            <td className="number">{quantity(before)}</td>
            <td className="number strong">{quantity(after)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {canReview && request.status === 'PENDING' && <div className="form-actions actions">
        <button type="button" className="button danger-text" disabled={review.isPending}
          onClick={() => review.mutate({ id: request.id, decision: 'REJECTED' })}>Từ chối</button>
        <button type="button" className="button button-primary" disabled={review.isPending}
          onClick={() => review.mutate({ id: request.id, decision: 'APPROVED' })}>Duyệt và áp dụng</button>
      </div>}
    </details>)}
  </section>;
}
