import { useApp } from "../../app/workspace-provider";
import { RecordList } from "../../shared/ui/record-list";
import { RecordEditor } from "../../shared/ui/record-editor";
export function CategoriesPage() {
  const { data, manager, mutate } = useApp();
  return (
    <RecordList
      kind="category"
      title="Categories"
      description="A simple structure for a growing catalogue."
      records={data.categories}
      allowed={manager}
      columns={[
        {
          title: "Products",
          render: (r) =>
            data.products.filter((p) => p.categoryId === r.id).length,
        },
      ]}
      editor={(record, onClose) => (
        <RecordEditor
          kind="category"
          resource="categories"
          record={record}
          onClose={onClose}
          onSave={mutate}
        />
      )}
    />
  );
}
