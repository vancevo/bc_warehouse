import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useState } from 'react';
import { LoadingState } from '../components/Loading';
import { KitRecipeRequests } from '../components/KitRecipeRequests';
import { PageHeader } from '../components/PageHeader';
import { api, ApiError, saveDownload } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Kit, KitRecipeRequest, Material } from '../lib/types';

interface RecipeDraft {
  updatedAt: string;
  items: Array<{ material: Kit['items'][number]['material']; quantity: string }>;
}

export function KitRecipePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canEdit = user?.role === 'ADMIN' || user?.role === 'STAFF';
  const [kitId, setKitId] = useState('');
  const [draft, setDraft] = useState<RecipeDraft | null>(null);
  const [materialId, setMaterialId] = useState('');
  const kits = useQuery({ queryKey: ['kits'], queryFn: () => api<Kit[]>('/kits') });
  const materials = useQuery({
    queryKey: ['materials', 'active'],
    queryFn: () => api<Material[]>('/materials?active=true'),
    enabled: Boolean(draft) && canEdit,
  });

  const kit = kits.data?.find((item) => item.id === kitId) ?? kits.data?.[0];
  const requests = useQuery({
    queryKey: ['kit-recipe-requests', kit?.id],
    queryFn: () => api<KitRecipeRequest[]>(`/kits/${kit?.id}/recipe-requests`),
    enabled: canEdit && Boolean(kit),
  });
  const requestsUnavailable = requests.error instanceof ApiError && requests.error.status === 404;
  const pendingRequest = requests.data?.some((request) => request.status === 'PENDING');
  const items = draft?.items ?? kit?.items ?? [];
  const usedMaterials = new Set(items.map((item) => item.material.id));
  const availableMaterials = materials.data?.filter((material) => !usedMaterials.has(material.id)) ?? [];
  const materialToAdd = availableMaterials.find((material) => material.id === materialId);

  const save = useMutation({
    mutationFn: ({ id, recipe }: { id: string; recipe: RecipeDraft }) => api<KitRecipeRequest>(`/kits/${id}/recipe-requests`, {
      method: 'POST',
      body: JSON.stringify({
        updatedAt: recipe.updatedAt,
        items: recipe.items.map(({ material, quantity }) => ({ materialId: material.id, quantity: Number(quantity) })),
      }),
    }),
    onSuccess: async (_, { id }) => {
      setDraft(null);
      await queryClient.invalidateQueries({ queryKey: ['kit-recipe-requests', id] });
    },
  });

  const download = useMutation({
    mutationFn: async (selected: Kit) => {
      const [kits, excel] = await Promise.all([api<Kit[]>('/kits'), import('../lib/kitRecipeExcel')]);
      const saved = kits.find((item) => item.id === selected.id);
      if (!saved) throw new Error('Không tìm thấy KIT để xuất định mức.');
      const workbook = excel.buildKitRecipeWorkbook(saved);
      const bytes = await workbook.xlsx.writeBuffer();
      saveDownload(new Blob([bytes], { type: excel.KIT_RECIPE_EXCEL_TYPE }), excel.kitRecipeExcelFilename(saved));
    },
  });
  const conflict = save.error instanceof ApiError && save.error.status === 409;

  function edit(selected: Kit) {
    save.reset();
    setKitId(selected.id);
    setMaterialId('');
    setDraft({
      updatedAt: selected.updatedAt,
      items: selected.items.map(({ material, quantity }) => ({ material, quantity: String(quantity) })),
    });
  }

  function cancel() {
    setDraft(null);
    save.reset();
    if (conflict) void Promise.all([kits.refetch(), requests.refetch()]);
  }

  function changeQuantity(id: string, quantity: string) {
    setDraft((current) => current && {
      ...current,
      items: current.items.map((item) => item.material.id === id ? { ...item, quantity } : item),
    });
  }

  function removeMaterial(id: string) {
    setDraft((current) => current && {
      ...current,
      items: current.items.filter((item) => item.material.id !== id),
    });
  }

  function addMaterial() {
    if (!materialToAdd) return;
    setDraft((current) => current && {
      ...current,
      items: [...current.items, { material: materialToAdd, quantity: '1' }],
    });
    setMaterialId('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (kit && draft?.items.length && !save.isPending && !conflict) {
      save.mutate({ id: kit.id, recipe: draft });
    }
  }

  return <>
    <PageHeader
      title="Định mức KIT"
      description="Xem số lượng vật tư cần cho một bộ KIT. Định mức đã lưu được dùng chung cho tất cả hub."
      action={kit && <div className="actions kit-recipe-actions">
        <button className="button" disabled={download.isPending || save.isPending} onClick={() => download.mutate(kit)}>
          {download.isPending ? 'Đang tạo Excel…' : 'Tải Excel định mức'}
        </button>
        {canEdit && !draft && <button className="button button-primary"
          disabled={kits.isFetching || requests.isFetching || requests.isError || pendingRequest || save.isPending} onClick={() => edit(kit)}>
          {pendingRequest ? 'Đang chờ duyệt' : 'Đề xuất chỉnh sửa'}
        </button>}
      </div>}
    />
    {download.error && <div className="alert alert-error" role="alert">{download.error.message}</div>}
    {kits.isPending ? <LoadingState message="Đang tải định mức KIT…" /> : !kit ? (
      <div className="card compact">
        {kits.isError ? <div role="alert">{kits.error.message}{' '}<button className="button" onClick={() => void kits.refetch()}>Thử lại</button></div> : 'Chưa có KIT.'}
      </div>
    ) : <>
      <div className="filters card compact">
        <label className="grow">Loại KIT
          <select value={kit.id} disabled={Boolean(draft) || save.isPending || download.isPending} onChange={(event) => {
            setKitId(event.target.value);
            save.reset();
            download.reset();
          }}>
            {kits.data?.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}
          </select>
        </label>
      </div>
      {save.isSuccess && <div className="alert alert-success" role="status">Đã gửi yêu cầu chỉnh sửa {kit.code} cho Admin.</div>}
      <form className="card compact" onSubmit={submit}>
        {draft && <>
          <p className="kit-recipe-note">Thay đổi có hiệu lực sau khi Admin duyệt. File Excel dùng định mức đang áp dụng.</p>
          {save.error && <div className="alert alert-error" role="alert">{save.error.message}</div>}
          <div className="filters kit-recipe-picker">
            <label className="grow">Vật tư thêm vào KIT
              <select value={materialId} disabled={save.isPending || !availableMaterials.length} onChange={(event) => setMaterialId(event.target.value)}>
                <option value="">
                  {materials.isFetching ? 'Đang tải vật tư…' : availableMaterials.length ? 'Chọn vật tư' : 'Không có vật tư để thêm'}
                </option>
                {availableMaterials.map((material) => <option key={material.id} value={material.id}>{material.code} — {material.name}</option>)}
              </select>
            </label>
            <button type="button" className="button" disabled={save.isPending || !materialToAdd} onClick={addMaterial}>Thêm vật tư</button>
          </div>
          {materials.isError && <div className="alert alert-error" role="alert">
            {materials.error.message}{' '}<button type="button" className="button" onClick={() => void materials.refetch()}>Thử lại</button>
          </div>}
        </>}
        <div className="table-wrap kit-recipe-table">
          <table>
            <thead><tr><th>Mã vật tư</th><th>Tên vật tư</th><th>ĐVT</th><th className="number">Số lượng mỗi bộ</th>{draft && <th>Thao tác</th>}</tr></thead>
            <tbody>
              {items.map(({ material, quantity }) => <tr key={material.id}>
                <td className="mono">{material.code}</td>
                <td>{material.name}</td>
                <td>{material.unit}</td>
                <td className="number">{draft ? (
                  <input
                    type="number" min="0.001" max="99999999999.999" step="0.001" required
                    aria-label={`Số lượng mỗi bộ của ${material.code}`}
                    placeholder="Nhập số lượng" value={quantity} disabled={save.isPending}
                    onChange={(event) => changeQuantity(material.id, event.target.value)}
                  />
                ) : Number(quantity).toLocaleString('vi-VN')}</td>
                {draft && <td>
                  <button type="button" className="button button-small danger-text" disabled={save.isPending}
                    aria-label={`Bỏ ${material.code}`} onClick={() => removeMaterial(material.id)}>Bỏ</button>
                </td>}
              </tr>)}
              {!items.length && <tr><td className="empty" colSpan={draft ? 5 : 4}>
                {draft ? 'Thêm ít nhất một vật tư để lưu định mức.' : 'KIT này chưa có định mức.'}
              </td></tr>}
            </tbody>
          </table>
        </div>
        {draft && <div className="form-actions actions kit-recipe-actions">
          <button type="button" className="button" disabled={save.isPending} onClick={cancel}>Hủy chỉnh sửa</button>
          <button type="submit" className="button button-primary" disabled={save.isPending || !items.length || conflict}>
            {save.isPending ? 'Đang gửi…' : 'Gửi duyệt'}
          </button>
        </div>}
      </form>
      {canEdit && !draft && <>
        {requests.isPending && <LoadingState message="Đang tải yêu cầu chỉnh sửa…" />}
        {requests.isError && <div className="alert alert-error" role="alert">
          {requestsUnavailable ? 'Tính năng duyệt định mức chưa khả dụng.' : requests.error.message}{' '}
          <button className="button" onClick={() => void requests.refetch()}>Thử lại</button>
        </div>}
        {requests.data && <KitRecipeRequests key={kit.id} kitId={kit.id} requests={requests.data} canReview={user?.role === 'ADMIN'} />}
      </>}
    </>}
  </>;
}
